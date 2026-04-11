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
  app.get("/echo", { websocket: true }, (connection) => {
    connection.socket.send(
      JSON.stringify({ type: "welcome", endpoint: "echo" })
    );

    connection.socket.on("message", (message: unknown) => {
      const parsed = parseMessage(message);
      if (parsed.type === "ping") {
        connection.socket.send(JSON.stringify({ type: "pong" }));
        return;
      }
      if (parsed.type === "echo") {
        connection.socket.send(
          JSON.stringify({ type: "echo", payload: parsed.payload ?? "" })
        );
        return;
      }
      connection.socket.send(
        JSON.stringify({ type: "unknown", payload: parsed.raw })
      );
    });
  });

  app.get("/ping", { websocket: true }, (connection) => {
    connection.socket.send(JSON.stringify({ type: "pong" }));
    connection.socket.on("message", (message: unknown) => {
      const parsed = parseMessage(message);
      if (parsed.type === "ping") {
        connection.socket.send(JSON.stringify({ type: "pong" }));
      }
    });
  });
}
