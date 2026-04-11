import Fastify from "fastify";
import cors from "@fastify/cors";
import dbPlugin from "./plugins/db.js";
import websocketPlugin from "./plugins/websocket.js";
import swaggerPlugin from "./plugins/swagger.js";
import healthRoutes from "./modules/health/routes.js";
import wsRoutes from "./modules/ws/routes.js";
import authRoutes from "./modules/auth/routes.js";
import walletRoutes from "./modules/wallets/routes.js";

export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(cors, { origin: true });
  app.register(dbPlugin);
  app.register(websocketPlugin);
  app.register(swaggerPlugin);
  app.register(authRoutes, { prefix: "/api/auth" });
  app.register(walletRoutes, { prefix: "/api/wallets" });
  app.register(healthRoutes, { prefix: "/health" });
  app.register(wsRoutes, { prefix: "/ws" });

  return app;
}
