import { z } from "zod";

export const BASE_ERROR_CODES = [
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "METHOD_NOT_ALLOWED",
  "CONFLICT",
  "INTERNAL_SERVER_ERROR",
  "NOT_IMPLEMENTED",
  "SERVICE_UNAVAILABLE",
  "TOO_MANY_REQUESTS",
] as const;

export const BAD_REQUEST_CODE = "BAD_REQUEST" as const;

export const BASE_RESPONSE_SCHEMA = z.discriminatedUnion("success", [
  z.object({
    success: z.literal(true),
    data: z.any(),
  }),
  z.object({
    success: z.literal(false),
    error: z.object({
      code: z.enum(BASE_ERROR_CODES).or(z.string().min(1).max(255)),
      message: z.string().min(1).max(255),
    }),
  }),
]);
