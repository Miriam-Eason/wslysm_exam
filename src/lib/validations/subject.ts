// 科目字典校验（教师快捷创建 & 超管管理/合并）
import { z } from "zod";

export const upsertTeacherSubjectSchema = z.object({
  name: z.string().trim().min(1, "科目名称不能为空").max(60, "科目名称最多 60 字"),
  color: z.string().trim().max(20).nullable().optional(),
});

export const createAdminSubjectSchema = z.object({
  departmentId: z.number().int().positive("请选择所属系部"),
  name: z.string().trim().min(1, "科目名称不能为空").max(60, "科目名称最多 60 字"),
  color: z.string().trim().max(20).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
});

export const updateAdminSubjectSchema = z.object({
  departmentId: z.number().int().positive("请选择所属系部").optional(),
  name: z.string().trim().min(1, "科目名称不能为空").max(60, "科目名称最多 60 字").optional(),
  color: z.string().trim().max(20).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export const mergeSubjectsSchema = z.object({
  targetSubjectId: z.number().int().positive("请选择目标主科目"),
  sourceSubjectIds: z
    .array(z.number().int().positive())
    .min(1, "至少选择一个待合并科目")
    .max(50),
});
