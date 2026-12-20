import type { z } from "zod";

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  return schema.parse(value);
}

export function pagination(page?: number, pageSize?: number) {
  const safePage = Math.max(1, page ?? 1);
  const safeSize = Math.min(100, Math.max(1, pageSize ?? 20));
  return {
    page: safePage,
    pageSize: safeSize,
    skip: (safePage - 1) * safeSize,
    take: safeSize,
  };
}
