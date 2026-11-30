import Fastify from "fastify";
import cors from "@fastify/cors";
import dbPlugin from "./plugins/db.js";
import websocketPlugin from "./plugins/websocket.js";
import swaggerPlugin from "./plugins/swagger.js";
import authPlugin from "./plugins/auth.js";
import healthRoutes from "./modules/health/routes.js";
import wsRoutes from "./modules/ws/routes.js";
import authRoutes from "./modules/auth/routes.js";
import walletRoutes from "./modules/wallets/routes.js";
import settingsRoutes from "./modules/settings/routes.js";
import logsRoutes from "./modules/logs/routes.js";
import { env } from "./config/env.js";

export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
  });
  app.register(dbPlugin);
  app.register(authPlugin);
  app.addHook("onRequest", async (request, reply) => {
    if (request.url.startsWith("/health") || request.url.startsWith("/api/auth/login")) {
      return;
    }

    await app.authenticate(request, reply);
    if (reply.sent) return;

    if (
      request.url.startsWith("/api/") &&
      !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
      request.user.role !== "ADMIN"
    ) {
      await reply.code(403).send({ message: "Administrator role required" });
    }
  });
  app.register(websocketPlugin);
  app.register(swaggerPlugin);
  app.register(authRoutes, { prefix: "/api/auth" });
  app.register(walletRoutes, { prefix: "/api/wallets" });
  app.register(logsRoutes, { prefix: "/api/logs" });
  app.register(settingsRoutes, { prefix: "/api/settings" });
  app.register(healthRoutes, { prefix: "/health" });
  app.register(wsRoutes, { prefix: "/ws" });

  return app;
}
