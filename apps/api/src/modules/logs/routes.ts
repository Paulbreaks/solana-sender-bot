import type { FastifyInstance } from "fastify";

export default async function logsRoutes(app: FastifyInstance) {
  app.get(
    "/",
    {
      schema: {
        tags: ["logs"],
        querystring: {
          type: "object",
          properties: {
            page: { type: "integer", minimum: 1, default: 1 },
            limit: { type: "integer", minimum: 1, maximum: 100, default: 100 }
          }
        },
        response: {
          200: {
            type: "object",
            properties: {
              items: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "integer" },
                    amount: { type: "string" },
                    txid: { type: "string" },
                    createdAt: { type: "string" }
                  },
                  required: ["id", "amount", "txid", "createdAt"]
                }
              },
              page: { type: "integer" },
              limit: { type: "integer" },
              total: { type: "integer" },
              totalPages: { type: "integer" }
            },
            required: ["items", "page", "limit", "total", "totalPages"]
          }
        }
      }
    },
    async (request) => {
      const query = request.query as { page?: number; limit?: number };
      const page = Math.max(1, query.page ?? 1);
      const limit = Math.min(100, Math.max(1, query.limit ?? 100));
      const skip = (page - 1) * limit;

      const [total, logs] = await Promise.all([
        app.prisma.log.count(),
        app.prisma.log.findMany({
          orderBy: { createdAt: "desc" },
          skip,
          take: limit
        })
      ]);

      const totalPages = Math.max(1, Math.ceil(total / limit));

      return {
        items: logs.map((item: { id: number; amount: { toFixed: (digits: number) => string }; txid: string; createdAt: Date }) => ({
          id: item.id,
          amount: item.amount.toFixed(2),
          txid: item.txid,
          createdAt: item.createdAt.toISOString()
        })),
        page,
        limit,
        total,
        totalPages
      };
    }
  );
}
