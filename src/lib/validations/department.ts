// 超管：系部维护校验
import { z } from "zod";

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(1, "系部名称不能为空").max(80, "系部名称最多 80 字"),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
});

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(1, "系部名称不能为空").max(80, "系部名称最多 80 字").optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});
