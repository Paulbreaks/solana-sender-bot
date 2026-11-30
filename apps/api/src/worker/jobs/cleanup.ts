import { createHash } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import fernet from "fernet";
import { SdkTransferError, transferSplToken } from "@usdtx/sol-sdk";
import { env } from "../../config/env.js";

type LoggerLike = {
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
};

type PrismaExecutor = PrismaClient | Prisma.TransactionClient;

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

function decryptPrivateKey(encrypted: string): string {
  const token = new fernet.Token({
    secret,
    token: encrypted,
    ttl: 0
  });
  return token.decode();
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

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error("RPC timeout")), timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timeoutId) clearTimeout(timeoutId);
  });
}

function randomIntInclusive(min: number, max: number): number {
  const low = Math.ceil(min);
  const high = Math.floor(max);
  return Math.floor(Math.random() * (high - low + 1)) + low;
}

function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error ?? "Unknown error");
}

async function notifyTelegramLastWalletStub(params: {
  logger: LoggerLike;
  lastWalletPubkey: string;
}): Promise<void> {
  params.logger.warn(
    {
      type: "telegram_stub",
      event: "last_working_wallet",
      lastWalletPubkey: params.lastWalletPubkey
    },
    "telegram notify stub: only one working wallet left"
  );
}

async function writeError(params: {
  prisma: PrismaExecutor;
  senderPubkey: string;
  receiverPubkey: string;
  amount: number;
  text: string;
}): Promise<void> {
  await params.prisma.errorLog.create({
    data: {
      senderPubkey: params.senderPubkey,
      receiverPubkey: params.receiverPubkey,
      amount: params.amount.toString(),
      text: params.text
    }
  });
}

async function markSenderNoSol(prisma: PrismaExecutor, senderId: number): Promise<void> {
  await prisma.wallet.update({
    where: { id: senderId },
    data: {
      emptySol: false,
      updatedAt: new Date()
    }
  });
}

async function markSenderNoToken(prisma: PrismaExecutor, senderId: number): Promise<void> {
  await prisma.wallet.update({
    where: { id: senderId },
    data: {
      emptyToken: false,
      updatedAt: new Date()
    }
  });
}

export async function cleanup(params: {
  prisma: PrismaExecutor;
  logger: LoggerLike;
}): Promise<void> {
  const { prisma, logger } = params;

  const [setting, token, wallets] = await Promise.all([
    prisma.setting.findFirst({
      orderBy: { id: "asc" },
      select: { status: true, minAmount: true, maxAmount: true }
    }),
    prisma.token.findFirst({
      orderBy: { createdAt: "asc" },
      select: { pubkey: true, symbol: true, decimal: true }
    }),
    prisma.wallet.findMany({
      where: { emptySol: true, emptyToken: true },
      select: { id: true, pubkey: true, encryptedPrivatekey: true }
    })
  ]);

  if (!setting) {
    logger.warn({}, "worker bot skipped: settings not configured");
    return;
  }

  if (setting.status !== "ON") {
    return;
  }

  if (!token) {
    logger.warn({}, "worker bot skipped: token not configured");
    return;
  }

  if (wallets.length < 2) {
    if (wallets.length === 1) {
      const existingSetting = await prisma.setting.findFirst({
        orderBy: { id: "asc" },
        select: { id: true, status: true }
      });

      if (existingSetting && existingSetting.status !== "OFF") {
        await prisma.setting.update({
          where: { id: existingSetting.id },
          data: { status: "OFF" }
        });

        await notifyTelegramLastWalletStub({
          logger,
          lastWalletPubkey: wallets[0].pubkey
        });

        logger.warn(
          { lastWalletPubkey: wallets[0].pubkey },
          "worker switched bot off: only one working wallet left"
        );
      }
    }
    return;
  }

  const minAmount = Math.min(setting.minAmount, setting.maxAmount);
  const maxAmount = Math.max(setting.minAmount, setting.maxAmount);
  const initialAmount = randomIntInclusive(minAmount, maxAmount);

  const senderIndex = randomIntInclusive(0, wallets.length - 1);
  let receiverIndex = randomIntInclusive(0, wallets.length - 1);
  while (receiverIndex === senderIndex) {
    receiverIndex = randomIntInclusive(0, wallets.length - 1);
  }

  const sender = wallets[senderIndex];
  const receiver = wallets[receiverIndex];
  const senderSecretKeyBase64 = decryptPrivateKey(sender.encryptedPrivatekey);

  const transferOnce = async (amount: number): Promise<{ signature: string }> => {
    const amountRaw = toRawAmountString(amount, token.decimal);
    if (!amountRaw || amountRaw === "0") {
      throw new Error("Invalid amount for token decimal");
    }

    return withTimeout(
      transferSplToken({
        rpcUrl: env.SOLANA_RPC_URL,
        fromSecretKeyBase64: senderSecretKeyBase64,
        toPubkey: receiver.pubkey,
        mintPubkey: token.pubkey,
        amountRaw,
        decimals: token.decimal
      }),
      env.SOLANA_TX_TIMEOUT
    );
  };

  const processFailure = async (amount: number, error: unknown) => {
    const message = toErrorMessage(error);
    await writeError({
      prisma,
      senderPubkey: sender.pubkey,
      receiverPubkey: receiver.pubkey,
      amount,
      text: message
    });

    if (error instanceof SdkTransferError && error.code === "INSUFFICIENT_SOL_BALANCE") {
      await markSenderNoSol(prisma, sender.id);
    }
  };

  try {
    const result = await transferOnce(initialAmount);
    await prisma.log.create({
      data: {
        amount: initialAmount.toFixed(2),
        txid: result.signature
      }
    });
    return;
  } catch (firstError) {
    if (
      firstError instanceof SdkTransferError &&
      firstError.code === "INSUFFICIENT_TOKEN_BALANCE"
    ) {
      try {
        const retryResult = await transferOnce(minAmount);
        await prisma.log.create({
          data: {
            amount: minAmount.toFixed(2),
            txid: retryResult.signature
          }
        });
        return;
      } catch (retryError) {
        await processFailure(minAmount, retryError);
        if (
          retryError instanceof SdkTransferError &&
          retryError.code === "INSUFFICIENT_TOKEN_BALANCE"
        ) {
          await markSenderNoToken(prisma, sender.id);
        }
        logger.warn(
          {
            sender: sender.pubkey,
            receiver: receiver.pubkey,
            amount: minAmount,
            token: token.symbol,
            error: toErrorMessage(retryError)
          },
          "worker transfer failed after retry"
        );
        return;
      }
    }

    await processFailure(initialAmount, firstError);
    logger.warn(
      {
        sender: sender.pubkey,
        receiver: receiver.pubkey,
        amount: initialAmount,
        token: token.symbol,
        error: toErrorMessage(firstError)
      },
      "worker transfer failed"
    );
  }
}
