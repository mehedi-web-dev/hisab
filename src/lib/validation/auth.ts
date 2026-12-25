import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("validation.emailInvalid").toLowerCase(),
  password: z.string().min(1, "validation.passwordRequired"),
});

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "validation.nameMin")
    .max(80, "validation.nameMax"),
  email: z.string().trim().email("validation.emailInvalid").toLowerCase(),
  password: z
    .string()
    .min(8, "validation.passwordMin")
    .max(128, "validation.passwordMax")
    .regex(/[A-Za-z]/, "validation.passwordLetter")
    .regex(/[0-9]/, "validation.passwordNumber"),
  organizationName: z
    .string()
    .trim()
    .min(2, "validation.orgNameMin")
    .max(100, "validation.orgNameMax"),
  locale: z.enum(["en", "bn"]).optional().default("en"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
