import type { FastifyInstance } from "fastify";
import { env } from "../../config/env.js";
import { verifyPassword } from "./password.js";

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
              email: { type: "string" },
              role: { type: "string", enum: ["ADMIN", "VIEWER"] }
            },
            required: ["id", "email", "role"]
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

      if (!user || !(await verifyPassword(password, user.password))) {
        return reply.code(401).send({ message: "Invalid credentials" });
      }

      const authUser = { id: user.id, email: user.email, role: user.role };
      const token = await reply.jwtSign(authUser, { expiresIn: "8h" });
      reply.setCookie(env.AUTH_COOKIE_NAME, token, {
        httpOnly: true,
        secure: env.AUTH_COOKIE_SECURE,
        sameSite: "strict",
        path: "/",
        maxAge: 60 * 60 * 8
      });
      return authUser;
    }
  );

  app.get("/me", async (request) => request.user);

  app.post("/logout", async (_request, reply) => {
    reply.clearCookie(env.AUTH_COOKIE_NAME, { path: "/" });
    return { loggedOut: true };
  });
}
