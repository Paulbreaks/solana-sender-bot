import type { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import fernet from "fernet";
import { generateSolanaWallets, getWalletBalances } from "@usdtx/sol-sdk";
import { env } from "../../config/env.js";

type WalletFilter = "all" | "working" | "new" | "no-sol" | "no-token";

function buildWhere(filter: WalletFilter) {
  if (filter === "working") {
    return { emptySol: true, emptyToken: true };
  }

  if (filter === "new") {
    return { emptySol: false, emptyToken: false, updatedAt: null };
  }

  if (filter === "no-sol") {
    return { emptySol: false, updatedAt: { not: null } };
  }

  if (filter === "no-token") {
    return { emptyToken: false, updatedAt: { not: null } };
  }

  return {};
}

function toUrlSafeBase64(value: Buffer): string {
  return value
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function normalizeFernetKey(rawKey: string): string {
  try {
    // Если ключ уже валидный Fernet, используем его как есть.
    // eslint-disable-next-line no-new
    new fernet.Secret(rawKey);
    return rawKey;
  } catch {
    const derived = toUrlSafeBase64(createHash("sha256").update(rawKey).digest());
    return derived;
  }
}

const secret = new fernet.Secret(normalizeFernetKey(env.FERNET_KEY));

function encryptPrivateKey(secretKeyBase64: string): string {
  const token = new fernet.Token({
    secret,
    time: Date.now()
  });
  return token.encode(secretKeyBase64);
}

function formatRawAmount(raw: string, decimals: number): string {
  const negative = raw.startsWith("-");
  const digits = negative ? raw.slice(1) : raw;
  const padded = digits.padStart(decimals + 1, "0");
  const splitAt = padded.length - decimals;
  const intPart = padded.slice(0, splitAt);
  const fracPart = padded.slice(splitAt).replace(/0+$/g, "");
  const value = fracPart.length > 0 ? `${intPart}.${fracPart}` : intPart;
  return negative ? `-${value}` : value;
}

export default async function walletRoutes(app: FastifyInstance) {
  app.get(
    "/:id/balance",
    {
      schema: {
        tags: ["wallets"],
        params: {
          type: "object",
          properties: {
            id: { type: "string", pattern: "^[1-9][0-9]*$" }
          },
          required: ["id"]
        },
        response: {
          200: {
            type: "object",
            properties: {
              walletId: { type: "integer" },
              pubkey: { type: "string" },
              sol: { type: "number" },
              tokens: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    pubkey: { type: "string" },
                    symbol: { type: "string" },
                    decimal: { type: "integer" },
                    amount: { type: "string" }
                  },
                  required: ["pubkey", "symbol", "decimal", "amount"]
                }
              }
            },
            required: ["walletId", "pubkey", "sol", "tokens"]
          },
          404: {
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
      const { id } = request.params as { id: string };
      const walletId = Number.parseInt(id, 10);

      const wallet = await app.prisma.wallet.findUnique({ where: { id: walletId } });
      if (!wallet) {
        return reply.code(404).send({ message: "Wallet not found" });
      }

      const tokensFromDb = await app.prisma.token.findMany({
        orderBy: { createdAt: "asc" }
      }) as Array<{
        pubkey: string;
        symbol: string;
        decimal: number;
      }>;

      const balances = await getWalletBalances({
        rpcUrl: env.SOLANA_RPC_URL,
        ownerPubkey: wallet.pubkey,
        mintPubkeys: tokensFromDb.map((item: { pubkey: string }) => item.pubkey)
      });

      return {
        walletId: wallet.id,
        pubkey: wallet.pubkey,
        sol: balances.sol,
        tokens: tokensFromDb.map((item: { pubkey: string; symbol: string; decimal: number }) => {
          const balance = balances.tokens.find((token) => token.mint === item.pubkey);
          const raw = balance?.amountRaw ?? "0";
          return {
            pubkey: item.pubkey,
            symbol: item.symbol,
            decimal: item.decimal,
            amount: formatRawAmount(raw, item.decimal)
          };
        })
      };
    }
  );

  app.delete(
    "/:id",
    {
      schema: {
        tags: ["wallets"],
        params: {
          type: "object",
          properties: {
            id: { type: "string", pattern: "^[1-9][0-9]*$" }
          },
          required: ["id"]
        },
        response: {
          200: {
            type: "object",
            properties: {
              deleted: { type: "boolean" }
            },
            required: ["deleted"]
          },
          404: {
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
      const { id } = request.params as { id: string };
      const walletId = Number.parseInt(id, 10);

      const wallet = await app.prisma.wallet.findUnique({ where: { id: walletId } });
      if (!wallet) {
        return reply.code(404).send({ message: "Wallet not found" });
      }

      await app.prisma.wallet.delete({ where: { id: walletId } });
      return { deleted: true };
    }
  );

  app.post(
    "/top-up",
    {
      schema: {
        tags: ["wallets"],
        body: {
          type: "object",
          properties: {
            walletId: { type: "integer", minimum: 1 },
            solFilled: { type: "boolean" },
            tokenFilled: { type: "boolean" }
          },
          required: ["walletId", "solFilled", "tokenFilled"]
        },
        response: {
          200: {
            type: "object",
            properties: {
              id: { type: "integer" },
              emptySol: { type: "boolean" },
              emptyToken: { type: "boolean" },
              updatedAt: { type: "string" }
            },
            required: ["id", "emptySol", "emptyToken", "updatedAt"]
          },
          400: {
            type: "object",
            properties: {
              message: { type: "string" }
            },
            required: ["message"]
          },
          404: {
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
      const { walletId, solFilled, tokenFilled } = request.body as {
        walletId: number;
        solFilled: boolean;
        tokenFilled: boolean;
      };

      if (!solFilled && !tokenFilled) {
        return reply.code(400).send({ message: "At least one top-up flag must be enabled" });
      }

      const wallet = await app.prisma.wallet.findUnique({
        where: { id: walletId }
      });

      if (!wallet) {
        return reply.code(404).send({ message: "Wallet not found" });
      }

      const updated = await app.prisma.wallet.update({
        where: { id: walletId },
        data: {
          emptySol: solFilled ? true : wallet.emptySol,
          emptyToken: tokenFilled ? true : wallet.emptyToken,
          updatedAt: new Date()
        }
      });

      return {
        id: updated.id,
        emptySol: updated.emptySol,
        emptyToken: updated.emptyToken,
        updatedAt: updated.updatedAt?.toISOString() ?? new Date().toISOString()
      };
    }
  );

  app.post(
    "/generate",
    {
      schema: {
        tags: ["wallets"],
        body: {
          type: "object",
          properties: {
            count: { type: "integer", minimum: 1, maximum: 300, default: 100 }
          }
        },
        response: {
          200: {
            type: "object",
            properties: {
              requested: { type: "integer" },
              created: { type: "integer" }
            },
            required: ["requested", "created"]
          }
        }
      }
    },
    async (request) => {
      const body = request.body as { count?: number } | undefined;
      const count = Math.min(300, Math.max(1, body?.count ?? 100));

      const wallets = generateSolanaWallets(count).map((wallet) => ({
        pubkey: wallet.pubkey,
        encryptedPrivatekey: encryptPrivateKey(wallet.secretKeyBase64),
        emptySol: false,
        emptyToken: false,
        updatedAt: null
      }));

      const result = await app.prisma.wallet.createMany({
        data: wallets,
        skipDuplicates: true
      });

      return { requested: count, created: result.count };
    }
  );

  app.get(
    "/",
    {
      schema: {
        tags: ["wallets"],
        querystring: {
          type: "object",
          properties: {
            filter: {
              type: "string",
              enum: ["all", "working", "new", "no-sol", "no-token"]
            }
          }
        }
      }
    },
    async (request) => {
      const query = request.query as { filter?: WalletFilter };
      const filter = query.filter ?? "all";

      const wallets = await app.prisma.wallet.findMany({
        where: buildWhere(filter),
        orderBy: { id: "desc" }
      });

      return { items: wallets };
    }
  );
}
