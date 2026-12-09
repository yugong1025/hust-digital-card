import { PrismaClient } from "@prisma/client";

// dev 热重载下复用同一个客户端，避免连接耗尽
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;