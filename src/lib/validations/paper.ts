// 试卷管理校验（Stage 3）
import { z } from "zod";
import { composeRuleSchema } from "@/lib/exam-compose";

export const paperQuestionInputSchema = z.object({
  questionId: z.number().int().positive(),
  score: z.number().min(0.5, "分值至少 0.5").max(100),
});

export const createPaperSchema = z.object({
  name: z.string().trim().min(1, "试卷名称不能为空").max(100, "试卷名称最多 100 字"),
  description: z.string().trim().max(500).nullable().optional(),
  subjectId: z.number().int().positive().nullable().optional(),
  subjectName: z.string().trim().max(60).nullable().optional(),
  visibility: z.enum(["PRIVATE", "DEPARTMENT"]).default("DEPARTMENT"),
  questions: z.array(paperQuestionInputSchema).min(1, "试卷至少包含 1 道题目").max(2000),
  blueprint: z
    .object({
      mode: z.enum(["WHOLE", "QUICK", "DETAILED"]),
      bankIds: z.array(z.number().int().positive()).min(1),
      rules: z.array(composeRuleSchema).default([]),
    })
    .nullable()
    .optional(),
});

export const updatePaperSchema = z.object({
  name: z.string().trim().min(1, "试卷名称不能为空").max(100, "试卷名称最多 100 字").optional(),
  description: z.string().trim().max(500).nullable().optional(),
  subjectId: z.number().int().positive().nullable().optional(),
  subjectName: z.string().trim().max(60).nullable().optional(),
  visibility: z.enum(["PRIVATE", "DEPARTMENT"]).optional(),
  // 更新题目编排：可保留既有 PaperQuestion（传 id）或从 Question 追加/替换（传 questionId）
  questions: z
    .array(
      z
        .object({
          id: z.number().int().positive().optional(),
          questionId: z.number().int().positive().optional(),
          score: z.number().min(0.5, "分值至少 0.5").max(100),
        })
        .refine((item) => item.id !== undefined || item.questionId !== undefined, {
          message: "每道题目必须提供 id 或 questionId",
        }),
    )
    .min(1, "试卷至少保留 1 道题目")
    .max(2000)
    .optional(),
});
