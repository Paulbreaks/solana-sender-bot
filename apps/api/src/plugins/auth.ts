import fp from "fastify-plugin";
import cookie from "@fastify/cookie";
import jwt from "@fastify/jwt";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { env } from "../config/env.js";

export type UserRole = "ADMIN" | "VIEWER";

export type AuthUser = {
  id: number;
  email: string;
  role: UserRole;
};

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: AuthUser;
    user: AuthUser;
  }
}

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export default fp(async (fastify: FastifyInstance) => {
  await fastify.register(cookie);
  await fastify.register(jwt, {
    secret: env.AUTH_JWT_SECRET,
    cookie: { cookieName: env.AUTH_COOKIE_NAME, signed: false }
  });

  fastify.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch {
      await reply.code(401).send({ message: "Authentication required" });
    }
  });
});
