import type { FastifyInstance } from "fastify";

export default async function healthRoutes(app: FastifyInstance) {
  app.get(
    "/",
    {
      schema: {
        tags: ["health"],
        response: {
          200: {
            type: "object",
            properties: {
              status: { type: "string" }
            },
            required: ["status"]
          }
        }
      }
    },
    async () => ({ status: "ok" })
  );

  app.get(
    "/db",
    {
      schema: {
        tags: ["health"],
        response: {
          200: {
            type: "object",
            properties: {
              status: { type: "string" },
              userCount: { type: "integer" }
            },
            required: ["status", "userCount"]
          }
        }
      }
    },
    async () => {
      const userCount = await app.prisma.user.count();
      return { status: "ok", userCount };
    }
  );
}
