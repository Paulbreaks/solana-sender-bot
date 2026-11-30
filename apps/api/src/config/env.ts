const portRaw = process.env.PORT ?? "38127";
const port = Number.parseInt(portRaw, 10);
const projectName = process.env.PROJECT_NAME ?? "usdtx";
const mysqlExternalPort = process.env.MYSQL_EXTERNAL_PORT ?? "43306";
function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be configured`);
  return value;
}

const fernetKey = requiredEnv("FERNET_KEY");
const authJwtSecret = requiredEnv("AUTH_JWT_SECRET");
const corsOrigin = requiredEnv("CORS_ORIGIN");
const solanaRpcUrl = requiredEnv("SOLANA_RPC_URL");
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
  AUTH_JWT_SECRET: authJwtSecret,
  AUTH_COOKIE_NAME: process.env.AUTH_COOKIE_NAME?.trim() || "usdtx_session",
  AUTH_COOKIE_SECURE: process.env.AUTH_COOKIE_SECURE === "true",
  CORS_ORIGIN: corsOrigin,
  SOLANA_RPC_URL: solanaRpcUrl,
  SOLANA_TX_TIMEOUT: Number.isFinite(solanaTxTimeout) ? solanaTxTimeout : 30000
};
