import type { FastifyInstance } from "fastify";

type SettingsResponse = {
  id: number;
  status: "on" | "off";
  timeSec: number;
  minAmount: number;
  maxAmount: number;
};

function toResponse(setting: {
  id: number;
  status: "ON" | "OFF";
  timeSec: number;
  minAmount: number;
  maxAmount: number;
}): SettingsResponse {
  return {
    id: setting.id,
    status: setting.status === "ON" ? "on" : "off",
    timeSec: setting.timeSec,
    minAmount: setting.minAmount,
    maxAmount: setting.maxAmount
  };
}

export default async function settingsRoutes(app: FastifyInstance) {
  app.get(
    "/tokens",
    {
      schema: {
        tags: ["settings"],
        response: {
          200: {
            type: "object",
            properties: {
              items: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    pubkey: { type: "string" },
                    symbol: { type: "string" },
                    decimal: { type: "integer" }
                  },
                  required: ["pubkey", "symbol", "decimal"]
                }
              }
            },
            required: ["items"]
          }
        }
      }
    },
    async () => {
      const items = await app.prisma.token.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          pubkey: true,
          symbol: true,
          decimal: true
        }
      });
      return { items };
    }
  );

  app.put(
    "/tokens",
    {
      schema: {
        tags: ["settings"],
        body: {
          type: "object",
          properties: {
            items: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  pubkey: { type: "string", minLength: 1 },
                  symbol: { type: "string", minLength: 1 },
                  decimal: { type: "integer", minimum: 0 }
                },
                required: ["pubkey", "symbol", "decimal"]
              }
            }
          },
          required: ["items"]
        },
        response: {
          200: {
            type: "object",
            properties: {
              saved: { type: "integer" }
            },
            required: ["saved"]
          },
          400: {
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
      const body = request.body as {
        items: Array<{
          pubkey: string;
          symbol: string;
          decimal: number;
        }>;
      };

      if (body.items.length > 1) {
        return reply.code(400).send({ message: "Only one token is allowed" });
      }

      const normalized = body.items.map((item) => ({
        pubkey: item.pubkey.trim(),
        symbol: item.symbol.trim(),
        decimal: item.decimal
      }));

      const hasInvalid = normalized.some(
        (item) => item.pubkey.length === 0 || item.symbol.length === 0 || item.decimal < 0
      );
      if (hasInvalid) {
        return reply.code(400).send({ message: "All token fields must be valid and non-empty" });
      }

      const unique = new Set(normalized.map((item) => item.pubkey));
      if (unique.size !== normalized.length) {
        return reply.code(400).send({ message: "Token pubkey must be unique" });
      }

      await app.prisma.$transaction([
        app.prisma.token.deleteMany({}),
        ...(normalized.length > 0
          ? [
              app.prisma.token.createMany({
                data: normalized
              })
            ]
          : [])
      ]);

      return { saved: normalized.length };
    }
  );

  app.get(
    "/",
    {
      schema: {
        tags: ["settings"],
        response: {
          200: {
            type: "object",
            properties: {
              id: { type: "integer" },
              status: { type: "string", enum: ["on", "off"] },
              timeSec: { type: "integer" },
              minAmount: { type: "integer" },
              maxAmount: { type: "integer" }
            },
            required: ["id", "status", "timeSec", "minAmount", "maxAmount"]
          }
        }
      }
    },
    async () => {
      const setting = await app.prisma.setting.upsert({
        where: { id: 1 },
        update: {},
        create: {
          id: 1,
          status: "ON",
          timeSec: 60,
          minAmount: 1,
          maxAmount: 1000
        }
      });

      return toResponse(setting as {
        id: number;
        status: "ON" | "OFF";
        timeSec: number;
        minAmount: number;
        maxAmount: number;
      });
    }
  );

  app.put(
    "/",
    {
      schema: {
        tags: ["settings"],
        body: {
          type: "object",
          properties: {
            status: { type: "string", enum: ["on", "off"] },
            timeSec: { type: "integer", minimum: 1 },
            minAmount: { type: "integer", minimum: 0 },
            maxAmount: { type: "integer", minimum: 0 }
          },
          required: ["status", "timeSec", "minAmount", "maxAmount"]
        },
        response: {
          200: {
            type: "object",
            properties: {
              id: { type: "integer" },
              status: { type: "string", enum: ["on", "off"] },
              timeSec: { type: "integer" },
              minAmount: { type: "integer" },
              maxAmount: { type: "integer" }
            },
            required: ["id", "status", "timeSec", "minAmount", "maxAmount"]
          },
          400: {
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
      const body = request.body as {
        status: "on" | "off";
        timeSec: number;
        minAmount: number;
        maxAmount: number;
      };

      if (body.maxAmount < body.minAmount) {
        return reply.code(400).send({ message: "maxAmount must be greater than or equal to minAmount" });
      }

      const setting = await app.prisma.setting.upsert({
        where: { id: 1 },
        update: {
          status: body.status === "on" ? "ON" : "OFF",
          timeSec: body.timeSec,
          minAmount: body.minAmount,
          maxAmount: body.maxAmount
        },
        create: {
          id: 1,
          status: body.status === "on" ? "ON" : "OFF",
          timeSec: body.timeSec,
          minAmount: body.minAmount,
          maxAmount: body.maxAmount
        }
      });

      return toResponse(setting as {
        id: number;
        status: "ON" | "OFF";
        timeSec: number;
        minAmount: number;
        maxAmount: number;
      });
    }
  );
}
