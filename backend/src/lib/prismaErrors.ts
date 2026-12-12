import { Prisma } from "@prisma/client";

/**
 * Checks whether an error is a Prisma unique constraint violation (P2002),
 * optionally matching a specific field or constraint name.
 */
export function isPrismaUniqueViolation(err: unknown, targetField?: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") {
    return false;
  }

  if (!targetField) {
    return true;
  }

  const target = err.meta?.target;
  if (Array.isArray(target)) {
    return target.some((item) => typeof item === "string" && item.includes(targetField));
  }
  if (typeof target === "string") {
    return target.includes(targetField);
  }
  return true;
}
