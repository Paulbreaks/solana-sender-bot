import Fastify from "fastify";
import { CronJob } from "cron";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup } from "./jobs/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const crontabPath = resolve(__dirname, "crontab.txt");

async function loadCrontab(): Promise<string | null> {
  try {
    const raw = await readFile(crontabPath, "utf8");
    const line = raw
      .split(/\r?\n/)
      .map((item) => item.trim())
      .find((item) => item.length > 0 && !item.startsWith("#"));
    return line ?? null;
  } catch {
    return null;
  }
}

const app = Fastify({ logger: true });

const schedule =
  process.env.CRON_SCHEDULE ?? (await loadCrontab()) ?? "*/1 * * * *";
const timezone = process.env.CRON_TZ ?? process.env.TZ ?? "UTC";

let running = false;

const job = new CronJob(
  schedule,
  async () => {
    if (running) {
      app.log.warn("cron tick skipped: previous run still in progress");
      return;
    }

    running = true;
    app.log.info({ schedule, timezone }, "cron tick");
    try {
      await cleanup();
      app.log.info("cron jobs completed");
    } catch (error) {
      app.log.error({ error }, "cron jobs failed");
    } finally {
      running = false;
    }
  },
  null,
  false,
  timezone
);

job.start();

const shutdown = async (signal: string) => {
  app.log.info({ signal }, "cron worker shutting down");
  job.stop();
  await app.close();
  process.exit(0);
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
