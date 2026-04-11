const portRaw = process.env.PORT ?? "38127";
const port = Number.parseInt(portRaw, 10);
const projectName = process.env.PROJECT_NAME ?? "usdtx";
const mysqlExternalPort = process.env.MYSQL_EXTERNAL_PORT ?? "43306";
const fernetKey = process.env.FERNET_KEY ?? "dev-fernet-key";
const solanaRpcUrl = process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";
const solanaTxTimeoutRaw = process.env.SOLANA_TX_TIMEOUT ?? "30000";
const solanaTxTimeout = Number.parseInt(solanaTxTimeoutRaw, 10);

export const env = {
  PORT: Number.isFinite(port) ? port : 38127,
  DATABASE_URL:
    process.env.DATABASE_URL ??
    `mysql://${projectName}:${projectName}@localhost:${mysqlExternalPort}/${projectName}`,
  SHADOW_DATABASE_URL:
    process.env.SHADOW_DATABASE_URL ??
    `mysql://root:${projectName}_root@mysql:3306/${projectName}_shadow`,
  FERNET_KEY: fernetKey,
  SOLANA_RPC_URL: solanaRpcUrl,
  SOLANA_TX_TIMEOUT: Number.isFinite(solanaTxTimeout) ? solanaTxTimeout : 30000
};
