// 学生删除与班级手动添加入参校验（PRD §11）
import { z } from "zod";
import { STUDENT_NO_REGEX } from "@/lib/constants";

export const deleteStudentsSchema = z.object({
  ids: z
    .array(z.number().int().positive())
    .min(1, "请至少选择一名学生")
    .max(500, "单次最多删除 500 名学生"),
});

export const addClassStudentSchema = z.object({
  studentNo: z.string().trim().regex(STUDENT_NO_REGEX, "学号须为 9-10 位数字"),
  name: z.string().trim().min(1, "姓名不能为空").max(30, "姓名不能超过 30 个字"),
});

export type DeleteStudentsInput = z.infer<typeof deleteStudentsSchema>;
export type AddClassStudentInput = z.infer<typeof addClassStudentSchema>;
