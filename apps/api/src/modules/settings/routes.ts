import type { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import fernet from "fernet";
import {
  generateSolanaWallet,
  getWalletBalances,
  SdkTransferError,
  transferSol,
  transferSplToken
} from "@usdtx/sol-sdk";
import { env } from "../../config/env.js";

type SettingsResponse = {
  id: number;
  status: "on" | "off";
  timeSec: number;
  minAmount: number;
  maxAmount: number;
};

function toUrlSafeBase64(value: Buffer): string {
  return value
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function normalizeFernetKey(rawKey: string): string {
  try {
    // eslint-disable-next-line no-new
    new fernet.Secret(rawKey);
    return rawKey;
  } catch {
    return toUrlSafeBase64(createHash("sha256").update(rawKey).digest());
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

function decryptPrivateKey(encrypted: string): string {
  const token = new fernet.Token({
    secret,
    token: encrypted,
    ttl: 0
  });
  return token.decode();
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

function toRawAmountString(units: number, decimals: number): string | null {
  if (!Number.isFinite(units) || units <= 0) {
    return null;
  }

  const amountText = units.toString();
  if (amountText.includes("e") || amountText.includes("E")) {
    return null;
  }

  const [intPart, fracPart = ""] = amountText.split(".");
  if (fracPart.length > decimals) {
    return null;
  }

  const raw = `${intPart}${fracPart.padEnd(decimals, "0")}`.replace(/^0+(?=\d)/, "");
  return raw.length > 0 ? raw : "0";
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("RPC timeout")), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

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
    "/admin-wallet",
    {
      schema: {
        tags: ["settings"],
        response: {
          200: {
            type: "object",
            properties: {
              item: {
                anyOf: [
                  {
                    type: "null"
                  },
                  {
                    type: "object",
                    properties: {
                      id: { type: "integer" },
                      pubkey: { type: "string" }
                    },
                    required: ["id", "pubkey"]
                  }
                ]
              }
            },
            required: ["item"]
          }
        }
      }
    },
    async () => {
      const item = await app.prisma.adminWallet.findFirst({
        orderBy: { id: "asc" },
        select: { id: true, pubkey: true }
      });
      return { item };
    }
  );

  app.post(
    "/admin-wallet",
    {
      schema: {
        tags: ["settings"],
        response: {
          200: {
            type: "object",
            properties: {
              id: { type: "integer" },
              pubkey: { type: "string" }
            },
            required: ["id", "pubkey"]
          }
        }
      }
    },
    async () => {
      const existing = await app.prisma.adminWallet.findFirst({
        orderBy: { id: "asc" },
        select: { id: true, pubkey: true }
      });
      if (existing) {
        return existing;
      }

      const wallet = generateSolanaWallet();
      const created = await app.prisma.adminWallet.create({
        data: {
          pubkey: wallet.pubkey,
          encryptedPrivatekey: encryptPrivateKey(wallet.secretKeyBase64)
        },
        select: { id: true, pubkey: true }
      });

      return created;
    }
  );

  app.delete(
    "/admin-wallet/:id",
    {
      schema: {
        tags: ["settings"],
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
      const adminWalletId = Number.parseInt(id, 10);

      const existing = await app.prisma.adminWallet.findUnique({
        where: { id: adminWalletId },
        select: { id: true }
      });

      if (!existing) {
        return reply.code(404).send({ message: "Admin wallet not found" });
      }

      await app.prisma.adminWallet.delete({ where: { id: adminWalletId } });
      return { deleted: true };
    }
  );

  app.get(
    "/admin-wallet/:id/balance",
    {
      schema: {
        tags: ["settings"],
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
      const adminWalletId = Number.parseInt(id, 10);

      const wallet = await app.prisma.adminWallet.findUnique({
        where: { id: adminWalletId },
        select: { id: true, pubkey: true }
      });

      if (!wallet) {
        return reply.code(404).send({ message: "Admin wallet not found" });
      }

      const tokensFromDb = await app.prisma.token.findMany({
        orderBy: { createdAt: "asc" },
        select: {
          pubkey: true,
          symbol: true,
          decimal: true
        }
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
          return {
            pubkey: item.pubkey,
            symbol: item.symbol,
            decimal: item.decimal,
            amount: formatRawAmount(balance?.amountRaw ?? "0", item.decimal)
          };
        })
      };
    }
  );

  app.post(
    "/tests/transfer",
    {
      schema: {
        tags: ["settings"],
        body: {
          type: "object",
          properties: {
            walletPubkey: { type: "string", minLength: 32, maxLength: 64 },
            asset: { type: "string", enum: ["sol", "token"] },
            amount: { type: "number", minimum: 0 }
          },
          required: ["walletPubkey", "asset", "amount"]
        },
        response: {
          200: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              message: { type: "string" },
              signature: { anyOf: [{ type: "string" }, { type: "null" }] },
              errorCode: { anyOf: [{ type: "string" }, { type: "null" }] }
            },
            required: ["success", "message", "signature", "errorCode"]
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
      const body = request.body as {
        walletPubkey: string;
        asset: "sol" | "token";
        amount: number;
      };

      if (!Number.isFinite(body.amount) || body.amount <= 0) {
        return reply.code(400).send({ message: "Amount must be greater than 0" });
      }

      const adminWallet = await app.prisma.adminWallet.findFirst({
        orderBy: { id: "asc" }
      });
      if (!adminWallet) {
        return reply.code(400).send({ message: "Admin wallet is not created" });
      }

      const targetPubkey = body.walletPubkey.trim();
      if (targetPubkey.length === 0) {
        return reply.code(400).send({ message: "Target wallet address is required" });
      }

      if (targetPubkey === adminWallet.pubkey) {
        return reply.code(400).send({ message: "Target wallet must be different from admin wallet" });
      }

      const adminSecretKeyBase64 = decryptPrivateKey(adminWallet.encryptedPrivatekey);

      try {
        if (body.asset === "sol") {
          const amountSol = body.amount;
          const result = await withTimeout(
            transferSol({
              rpcUrl: env.SOLANA_RPC_URL,
              fromSecretKeyBase64: adminSecretKeyBase64,
              toPubkey: targetPubkey,
              amountSol
            }),
            env.SOLANA_TX_TIMEOUT
          );

          return {
            success: true,
            message: `SOL transfer success (${amountSol} SOL)`,
            signature: result.signature,
            errorCode: null
          };
        }

        const token = await app.prisma.token.findFirst({
          orderBy: { createdAt: "asc" },
          select: { pubkey: true, symbol: true, decimal: true }
        });
        if (!token) {
          return reply.code(400).send({ message: "Token is not configured in settings" });
        }

        const amountRaw = toRawAmountString(body.amount, token.decimal);
        if (!amountRaw || amountRaw === "0") {
          return reply.code(400).send({ message: "Invalid token amount for current decimal" });
        }

        const result = await withTimeout(
          transferSplToken({
            rpcUrl: env.SOLANA_RPC_URL,
            fromSecretKeyBase64: adminSecretKeyBase64,
            toPubkey: targetPubkey,
            mintPubkey: token.pubkey,
            amountRaw,
            decimals: token.decimal
          }),
          env.SOLANA_TX_TIMEOUT
        );

        await app.prisma.log.create({
          data: {
            amount: body.amount.toFixed(2),
            txid: result.signature
          }
        });

        return {
          success: true,
          message: `Token transfer success (${token.symbol}: ${body.amount})`,
          signature: result.signature,
          errorCode: null
        };
      } catch (error) {
        const errorCode = error instanceof SdkTransferError ? error.code : "RPC_ERROR";
        const message =
          error instanceof Error && error.message.length > 0
            ? error.message
            : "Transfer failed";

        return {
          success: false,
          message,
          signature: null,
          errorCode
        };
      }
    }
  );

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
