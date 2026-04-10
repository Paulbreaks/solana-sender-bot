const portRaw = process.env.PORT ?? "38127";
const port = Number.parseInt(portRaw, 10);
const projectName = process.env.PROJECT_NAME ?? "usdtx";
const mysqlExternalPort = process.env.MYSQL_EXTERNAL_PORT ?? "43306";

export const env = {
  PORT: Number.isFinite(port) ? port : 38127,
  DATABASE_URL:
    process.env.DATABASE_URL ??
    `mysql://${projectName}:${projectName}@localhost:${mysqlExternalPort}/${projectName}`,
  SHADOW_DATABASE_URL:
    process.env.SHADOW_DATABASE_URL ??
    `mysql://root:${projectName}_root@mysql:3306/${projectName}_shadow`
};
