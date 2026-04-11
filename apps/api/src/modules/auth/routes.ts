import type { FastifyInstance } from "fastify";

export default async function authRoutes(app: FastifyInstance) {
  app.post(
    "/login",
    {
      schema: {
        tags: ["auth"],
        body: {
          type: "object",
          properties: {
            email: { type: "string" },
            password: { type: "string" }
          },
          required: ["email", "password"]
        },
        response: {
          200: {
            type: "object",
            properties: {
              id: { type: "integer" },
              email: { type: "string" }
            },
            required: ["id", "email"]
          },
          401: {
            type: "object",
            properties: {
              message: { type: "string" }
            },
            required: ["message"]
          }
        }
      }
    },
    async (request, reply) => {
      const { email, password } = request.body as {
        email: string;
        password: string;
      };

      const user = await app.prisma.user.findUnique({ where: { email } });

      if (!user || user.password !== password) {
        return reply.code(401).send({ message: "Invalid credentials" });
      }

      return { id: user.id, email: user.email };
    }
  );
}
