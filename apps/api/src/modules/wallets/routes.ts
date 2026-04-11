import type { FastifyInstance } from "fastify";

type WalletFilter = "all" | "working" | "new" | "no-sol" | "no-token";

function buildWhere(filter: WalletFilter) {
  if (filter === "working") {
    return { emptySol: false, emptyToken: false };
  }

  if (filter === "new") {
    return { updatedAt: null };
  }

  if (filter === "no-sol") {
    return { emptySol: true };
  }

  if (filter === "no-token") {
    return { emptyToken: true };
  }

  return {};
}

export default async function walletRoutes(app: FastifyInstance) {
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
