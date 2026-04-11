import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey
} from "@solana/web3.js";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";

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
