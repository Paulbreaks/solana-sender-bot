import type { FastifyInstance } from "fastify";

type WsMessage =
  | { type: "ping" }
  | { type: "echo"; payload?: string }
  | { type: "unknown"; raw: string };

function toText(message: unknown): string {
  if (typeof message === "string") return message;
  if (Buffer.isBuffer(message)) return message.toString("utf8");
  if (Array.isArray(message)) return Buffer.concat(message).toString("utf8");
  if (message instanceof ArrayBuffer) {
    return Buffer.from(message).toString("utf8");
  }
  return String(message);
}

function parseMessage(message: unknown): WsMessage {
  const text = toText(message);
  try {
    const parsed = JSON.parse(text) as { type?: string; payload?: string };
    if (parsed.type === "ping") return { type: "ping" };
    if (parsed.type === "echo") return { type: "echo", payload: parsed.payload };
    return { type: "unknown", raw: text };
  } catch {
    if (text === "ping") return { type: "ping" };
    return { type: "echo", payload: text };
  }
}

export default async function wsRoutes(app: FastifyInstance) {
  const sendSafe = (socket: { send: (data: string) => void }, payload: unknown) => {
    try {
      socket.send(JSON.stringify(payload));
    } catch {
      // ignore send errors after socket close
    }
  };

  app.get("/echo", { websocket: true }, (socket) => {
    sendSafe(socket, { type: "welcome", endpoint: "echo" });

    socket.on("message", (message: unknown) => {
      const parsed = parseMessage(message);
      if (parsed.type === "ping") {
        sendSafe(socket, { type: "pong" });
        return;
      }
      if (parsed.type === "echo") {
        sendSafe(socket, { type: "echo", payload: parsed.payload ?? "" });
        return;
      }
      sendSafe(socket, { type: "unknown", payload: parsed.raw });
    });
  });

  app.get("/ping", { websocket: true }, (socket) => {
    sendSafe(socket, { type: "pong" });
    socket.on("message", (message: unknown) => {
      const parsed = parseMessage(message);
      if (parsed.type === "ping") {
        sendSafe(socket, { type: "pong" });
      }
    });
  });

  app.get("/logs", { websocket: true }, (socket) => {
    let lastLogId: number | null = null;
    let closed = false;

    const getLatestLogId = async (): Promise<number | null> => {
      const latest = await app.prisma.log.findFirst({
        orderBy: { id: "desc" },
        select: { id: true }
      });
      return latest?.id ?? null;
    };

    const pushSnapshot = async () => {
      try {
        const latestId = await getLatestLogId();
        lastLogId = latestId;
        sendSafe(socket, { type: "logs:init", latestId });
      } catch {
        sendSafe(socket, { type: "logs:error", message: "Failed to load logs state" });
      }
    };

    const timer = setInterval(async () => {
      if (closed) return;
      try {
        const latestId = await getLatestLogId();
        if (latestId !== lastLogId) {
          lastLogId = latestId;
          sendSafe(socket, { type: "logs:update", latestId });
        }
      } catch {
        sendSafe(socket, { type: "logs:error", message: "Failed to check logs updates" });
      }
    }, 3000);

    void pushSnapshot();

    socket.on("message", (message: unknown) => {
      const parsed = parseMessage(message);
      if (parsed.type === "ping") {
        sendSafe(socket, { type: "pong" });
      }
    });

    socket.on("close", () => {
      closed = true;
      clearInterval(timer);
    });

    socket.on("error", () => {
      closed = true;
      clearInterval(timer);
    });
  });
}
