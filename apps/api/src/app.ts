import Fastify from "fastify";
import dbPlugin from "./plugins/db.js";
import websocketPlugin from "./plugins/websocket.js";
import swaggerPlugin from "./plugins/swagger.js";
import healthRoutes from "./modules/health/routes.js";
import wsRoutes from "./modules/ws/routes.js";

export function buildApp() {
  const app = Fastify({ logger: true });

  app.register(dbPlugin);
  app.register(websocketPlugin);
  app.register(swaggerPlugin);
  app.register(healthRoutes, { prefix: "/health" });
  app.register(wsRoutes, { prefix: "/ws" });

  return app;
}
