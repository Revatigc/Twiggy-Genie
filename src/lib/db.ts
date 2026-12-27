import { PrismaClient } from "@prisma/client";
const globalDb = globalThis as unknown as { twiggyDb?: PrismaClient };
export const db = globalDb.twiggyDb ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalDb.twiggyDb = db;
