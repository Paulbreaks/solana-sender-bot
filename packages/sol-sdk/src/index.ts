import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SendTransactionError,
  SystemProgram,
  Transaction,
  sendAndConfirmTransaction
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync
} from "@solana/spl-token";

export type GeneratedSolanaWallet = {
  pubkey: string;
  secretKeyBase64: string;
};

export function generateSolanaWallet(): GeneratedSolanaWallet {
  const keypair = Keypair.generate();
  return {
    pubkey: keypair.publicKey.toBase58(),
    secretKeyBase64: Buffer.from(keypair.secretKey).toString("base64")
  };
}

export function generateSolanaWallets(count: number): GeneratedSolanaWallet[] {
  return Array.from({ length: count }, () => generateSolanaWallet());
}

export type SolanaTokenBalance = {
  mint: string;
  amountRaw: string;
};

export type SolanaWalletBalances = {
  sol: number;
  tokens: SolanaTokenBalance[];
};

export type SolMaxTransferEstimate = {
  balanceLamports: number;
  rentExemptLamports: number;
  feeLamports: number;
  safetyLamports: number;
  maxTransferLamports: number;
  maxTransferSol: number;
};

export type SdkTransferErrorCode =
  | "INSUFFICIENT_SOL_BALANCE"
  | "INSUFFICIENT_TOKEN_BALANCE"
  | "RPC_ERROR";

export class SdkTransferError extends Error {
  code: SdkTransferErrorCode;

  constructor(code: SdkTransferErrorCode, message: string) {
    super(message);
    this.name = "SdkTransferError";
    this.code = code;
  }
}

function extractErrorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error ?? "");
}

async function extractErrorLogs(error: unknown, connection: Connection): Promise<string[]> {
  if (error instanceof SendTransactionError) {
    try {
      const logs = await error.getLogs(connection);
      return logs ?? [];
    } catch {
      return [];
    }
  }
  return [];
}

async function mapTransferError(
  operation: "sol" | "token",
  connection: Connection,
  error: unknown
): Promise<SdkTransferError> {
  const message = extractErrorText(error).toLowerCase();
  const logs = (await extractErrorLogs(error, connection)).join("\n").toLowerCase();
  const all = `${message}\n${logs}`;
  const hasInsufficientSolSignal =
    all.includes("insufficient lamports") ||
    all.includes("transfer: insufficient lamports") ||
    all.includes("insufficient funds for rent") ||
    all.includes("attempt to debit an account but found no record of a prior credit") ||
    all.includes("insufficient funds");

  if (operation === "sol") {
    if (hasInsufficientSolSignal) {
      return new SdkTransferError("INSUFFICIENT_SOL_BALANCE", "Insufficient SOL balance");
    }
  }

  if (operation === "token") {
    if (all.includes("insufficient funds for rent")) {
      return new SdkTransferError("INSUFFICIENT_SOL_BALANCE", "Insufficient SOL balance");
    }

    if (all.includes("insufficient lamports")) {
      return new SdkTransferError("INSUFFICIENT_SOL_BALANCE", "Insufficient SOL balance");
    }

    if (hasInsufficientSolSignal && all.includes("program 11111111111111111111111111111111")) {
      return new SdkTransferError("INSUFFICIENT_SOL_BALANCE", "Insufficient SOL balance");
    }

    if (hasInsufficientSolSignal && all.includes("associated token")) {
      return new SdkTransferError("INSUFFICIENT_SOL_BALANCE", "Insufficient SOL balance");
    }

    if (hasInsufficientSolSignal && all.includes("atokengp")) {
      return new SdkTransferError("INSUFFICIENT_SOL_BALANCE", "Insufficient SOL balance");
    }

    if (
      all.includes("instruction: transferchecked") && all.includes("insufficient funds")
    ) {
      return new SdkTransferError("INSUFFICIENT_TOKEN_BALANCE", "Insufficient token balance");
    }

    if (all.includes("insufficient funds") && all.includes("tokenkeg")) {
      return new SdkTransferError("INSUFFICIENT_TOKEN_BALANCE", "Insufficient token balance");
    }
  }

  return new SdkTransferError("RPC_ERROR", extractErrorText(error) || "RPC error");
}

export async function getWalletBalances(params: {
  rpcUrl: string;
  ownerPubkey: string;
  mintPubkeys: string[];
}): Promise<SolanaWalletBalances> {
  const connection = new Connection(params.rpcUrl, "confirmed");
  const owner = new PublicKey(params.ownerPubkey);

  const [lamports, tokenAccounts] = await Promise.all([
    connection.getBalance(owner),
    connection.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID })
  ]);

  const byMint = new Map<string, bigint>();

  for (const account of tokenAccounts.value) {
    const parsed = account.account.data.parsed;
    const info = parsed.info as {
      mint: string;
      tokenAmount: { amount: string };
    };
    const prev = byMint.get(info.mint) ?? 0n;
    byMint.set(info.mint, prev + BigInt(info.tokenAmount.amount));
  }

  const tokens = params.mintPubkeys.map((mint) => ({
    mint,
    amountRaw: (byMint.get(mint) ?? 0n).toString()
  }));

  return {
    sol: lamports / LAMPORTS_PER_SOL,
    tokens
  };
}

export async function transferSol(params: {
  rpcUrl: string;
  fromSecretKeyBase64: string;
  toPubkey: string;
  amountSol: number;
}): Promise<{ signature: string }> {
  const connection = new Connection(params.rpcUrl, "confirmed");
  const from = Keypair.fromSecretKey(Buffer.from(params.fromSecretKeyBase64, "base64"));
  const to = new PublicKey(params.toPubkey);
  const lamports = Math.floor(params.amountSol * LAMPORTS_PER_SOL);

  if (lamports <= 0) {
    throw new Error("Invalid SOL amount");
  }

  const tx = new Transaction().add(
    SystemProgram.transfer({
      fromPubkey: from.publicKey,
      toPubkey: to,
      lamports
    })
  );

  let signature: string;
  try {
    signature = await sendAndConfirmTransaction(connection, tx, [from], {
      commitment: "confirmed"
    });
  } catch (error) {
    throw await mapTransferError("sol", connection, error);
  }

  return { signature };
}

export async function estimateMaxSolTransfer(params: {
  rpcUrl: string;
  ownerPubkey: string;
  safetyLamports?: number;
}): Promise<SolMaxTransferEstimate> {
  const connection = new Connection(params.rpcUrl, "confirmed");
  const owner = new PublicKey(params.ownerPubkey);
  const safetyLamports = Math.max(0, params.safetyLamports ?? 10_000);

  const [balanceLamports, rentExemptLamports, latestBlockhash] = await Promise.all([
    connection.getBalance(owner, "confirmed"),
    connection.getMinimumBalanceForRentExemption(0, "confirmed"),
    connection.getLatestBlockhash("confirmed")
  ]);

  const feeTx = new Transaction({
    feePayer: owner,
    recentBlockhash: latestBlockhash.blockhash
  }).add(
    SystemProgram.transfer({
      fromPubkey: owner,
      toPubkey: owner,
      lamports: 1
    })
  );
  const feeInfo = await connection.getFeeForMessage(feeTx.compileMessage(), "confirmed");
  const feeLamports = feeInfo.value ?? 5_000;

  const mustKeep = rentExemptLamports + feeLamports + safetyLamports;
  const maxTransferLamports = Math.max(0, balanceLamports - mustKeep);

  return {
    balanceLamports,
    rentExemptLamports,
    feeLamports,
    safetyLamports,
    maxTransferLamports,
    maxTransferSol: maxTransferLamports / LAMPORTS_PER_SOL
  };
}

export async function transferSplToken(params: {
  rpcUrl: string;
  fromSecretKeyBase64: string;
  toPubkey: string;
  mintPubkey: string;
  amountRaw: string;
  decimals: number;
}): Promise<{ signature: string }> {
  const connection = new Connection(params.rpcUrl, "confirmed");
  const from = Keypair.fromSecretKey(Buffer.from(params.fromSecretKeyBase64, "base64"));
  const to = new PublicKey(params.toPubkey);
  const mint = new PublicKey(params.mintPubkey);
  const rawAmount = BigInt(params.amountRaw);

  if (rawAmount <= 0n) {
    throw new Error("Invalid token amount");
  }

  const fromAta = getAssociatedTokenAddressSync(
    mint,
    from.publicKey,
    false,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );
  const toAta = getAssociatedTokenAddressSync(
    mint,
    to,
    false,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );

  const tx = new Transaction();
  const toAtaInfo = await connection.getAccountInfo(toAta, "confirmed");
  if (!toAtaInfo) {
    tx.add(
      createAssociatedTokenAccountInstruction(
        from.publicKey,
        toAta,
        to,
        mint,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      )
    );
  }

  tx.add(
    createTransferCheckedInstruction(
      fromAta,
      mint,
      toAta,
      from.publicKey,
      rawAmount,
      params.decimals,
      [],
      TOKEN_PROGRAM_ID
    )
  );

  let signature: string;
  try {
    signature = await sendAndConfirmTransaction(connection, tx, [from], {
      commitment: "confirmed"
    });
  } catch (error) {
    throw await mapTransferError("token", connection, error);
  }

  return { signature };
}
