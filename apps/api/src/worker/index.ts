import Fastify from "fastify";
import { PrismaClient } from "@prisma/client";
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
let activeSettings: WorkerSettings = { status: "ON", timeSec: DEFAULT_TIME_SEC };

async function readSettings(): Promise<WorkerSettings> {
  const setting = await prisma.setting.findFirst({
    orderBy: { id: "asc" },
    select: { status: true, timeSec: true }
  });

  if (!setting) {
    return { status: "ON", timeSec: DEFAULT_TIME_SEC };
  }

  return {
    status: setting.status,
    timeSec: Math.max(1, setting.timeSec)
  };
}

const tick = async () => {
  if (activeSettings.status !== "ON") {
    app.log.info("worker tick skipped: bot status is off");
    return;
  }

  if (running) {
    app.log.warn("worker tick skipped: previous run still in progress");
    return;
  }

  running = true;
  app.log.info({ timeSec: activeSettings.timeSec }, "worker tick");
  try {
    await cleanup();
    app.log.info("worker jobs completed");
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
  app.log.info({ settings: activeSettings }, "worker started with settings");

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
