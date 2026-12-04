// 超管：教师账号入参校验（PRD §13/§18）
import { z } from "zod";

const usernameSchema = z
  .string()
  .trim()
  .min(3, "账号至少 3 位")
  .max(20, "账号最多 20 位")
  .regex(/^[A-Za-z0-9_]+$/, "账号仅支持字母、数字、下划线");

const passwordSchema = z.string().min(6, "密码至少 6 位").max(50, "密码过长");

export const createTeacherSchema = z.object({
  username: usernameSchema,
  name: z.string().trim().min(1, "姓名不能为空").max(30, "姓名过长"),
  password: passwordSchema,
  isAdmin: z.boolean().optional().default(false),
  departmentId: z.number().int().positive().nullable().optional(),
});

export const updateTeacherSchema = z.object({
  name: z.string().trim().min(1, "姓名不能为空").max(30, "姓名过长"),
  isAdmin: z.boolean(),
  password: z.union([passwordSchema, z.literal("")]).optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  migrateResources: z.boolean().optional().default(true),
});

export const transferDepartmentSchema = z.object({
  teacherIds: z.array(z.number().int().positive()).min(1, "至少选择一名教师").max(200),
  departmentId: z.number().int().positive("请选择目标系部"),
  migrateResources: z.boolean().default(true),
});

export type CreateTeacherInput = z.infer<typeof createTeacherSchema>;
export type UpdateTeacherInput = z.infer<typeof updateTeacherSchema>;
export type TransferDepartmentInput = z.infer<typeof transferDepartmentSchema>;
