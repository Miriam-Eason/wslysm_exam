// 题库与试卷库共享权限管理校验
import { z } from "zod";

export const SHARE_ROLES = ["MANAGER", "VIEWER"] as const;

export const addShareSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("teacher"),
    teacherId: z.number().int().positive("请选择有效的教师"),
    role: z.enum(SHARE_ROLES).default("VIEWER"),
  }),
  z.object({
    kind: z.literal("department"),
    departmentId: z.number().int().positive("请选择有效的系部"),
  }),
]);

export const updateShareRoleSchema = z.object({
  teacherId: z.number().int().positive("无效的教师 ID"),
  role: z.enum(SHARE_ROLES),
});

export const removeShareSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("teacher"),
    teacherId: z.number().int().positive("无效的教师 ID"),
  }),
  z.object({
    kind: z.literal("department"),
    departmentId: z.number().int().positive("无效的系部 ID"),
  }),
]);

export type AddShareInput = z.infer<typeof addShareSchema>;
export type UpdateShareRoleInput = z.infer<typeof updateShareRoleSchema>;
export type RemoveShareInput = z.infer<typeof removeShareSchema>;
