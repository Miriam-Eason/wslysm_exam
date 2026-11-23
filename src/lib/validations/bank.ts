// 题库入参校验（Stage 3 扩展：科目字典、可见性与自主刷题开关）
import { z } from "zod";

export const createBankSchema = z.object({
  name: z.string().trim().min(1, "题库名称不能为空").max(80, "题库名称过长"),
  description: z.string().trim().max(500).optional().nullable(),
  subject: z.string().trim().max(60).optional().nullable(),
  subjectId: z.number().int().positive().optional().nullable(),
  visibility: z.enum(["PRIVATE", "DEPARTMENT"]).optional().default("DEPARTMENT"),
  allowSelfPractice: z.boolean().optional().default(false),
});

export const updateBankSchema = z.object({
  name: z.string().trim().min(1, "题库名称不能为空").max(80, "题库名称过长").optional(),
  description: z.string().trim().max(500).optional().nullable(),
  subject: z.string().trim().max(60).optional().nullable(),
  subjectId: z.number().int().positive().optional().nullable(),
  visibility: z.enum(["PRIVATE", "DEPARTMENT"]).optional(),
  allowSelfPractice: z.boolean().optional(),
});

export type CreateBankInput = z.infer<typeof createBankSchema>;
export type UpdateBankInput = z.infer<typeof updateBankSchema>;
