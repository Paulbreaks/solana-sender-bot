import Fastify from "fastify";
import { Prisma, PrismaClient } from "@prisma/client";
import { cleanup } from "./jobs/index.js";

const app = Fastify({ logger: true });
const prisma = new PrismaClient();

const DEFAULT_TIME_SEC = 60;
const SETTINGS_POLL_MS = 3000;

type WorkerSettings = {
  status: "ON" | "OFF";
  timeSec: number;
};

let running = false;
let schedulerTimer: ReturnType<typeof setInterval> | null = null;
let settingsPollTimer: ReturnType<typeof setInterval> | null = null;
let activeSettings: WorkerSettings = { status: "OFF", timeSec: DEFAULT_TIME_SEC };

type LockResult = { acquired: number | bigint | null };

async function runWithWorkerLock(task: (tx: Prisma.TransactionClient) => Promise<void>) {
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const result = await tx.$queryRaw<LockResult[]>`
      SELECT GET_LOCK('usdtx_worker_tick', 0) AS acquired
    `;
    if (Number(result[0]?.acquired ?? 0) !== 1) {
      app.log.warn("worker tick skipped: another worker holds the database lock");
      return;
    }

    try {
      await task(tx);
    } finally {
      await tx.$queryRaw`SELECT RELEASE_LOCK('usdtx_worker_tick')`;
    }
  });
}

async function readSettings(): Promise<WorkerSettings> {
  const setting = await prisma.setting.findFirst({
    orderBy: { id: "asc" },
    select: { status: true, timeSec: true }
  });

  if (!setting) {
    return { status: "OFF", timeSec: DEFAULT_TIME_SEC };
  }

  return {
    status: setting.status,
    timeSec: Math.max(1, setting.timeSec)
  };
}

const tick = async () => {
  if (activeSettings.status !== "ON") {
    return;
  }

  if (running) {
    app.log.warn("worker tick skipped: previous run still in progress");
    return;
  }

  running = true;
  try {
    await runWithWorkerLock((tx) => cleanup({ prisma: tx, logger: app.log }));
  } catch (error) {
    app.log.error({ error }, "worker jobs failed");
  } finally {
    running = false;
  }
};

const restartScheduler = () => {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }

  schedulerTimer = setInterval(() => {
    void tick();
  }, activeSettings.timeSec * 1000);
};

const refreshSettings = async () => {
  try {
    const next = await readSettings();
    if (
      next.status !== activeSettings.status ||
      next.timeSec !== activeSettings.timeSec
    ) {
      app.log.info(
        { prev: activeSettings, next },
        "worker settings changed, rescheduling"
      );
      activeSettings = next;
      restartScheduler();
    }
  } catch (error) {
    app.log.error({ error }, "failed to refresh worker settings");
  }
};

const bootstrap = async () => {
  activeSettings = await readSettings();
  app.log.warn({ settings: activeSettings }, "worker started with settings");

  restartScheduler();
  settingsPollTimer = setInterval(() => {
    void refreshSettings();
  }, SETTINGS_POLL_MS);

  // Optional immediate run on boot when bot is on.
  void tick();
};

await bootstrap();

const shutdown = async (signal: string) => {
  app.log.info({ signal }, "worker shutting down");
  if (schedulerTimer) clearInterval(schedulerTimer);
  if (settingsPollTimer) clearInterval(settingsPollTimer);
  await prisma.$disconnect();
  await app.close();
  process.exit(0);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
