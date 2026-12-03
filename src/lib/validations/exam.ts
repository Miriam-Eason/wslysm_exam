import { z } from "zod";
import { composeRuleSchema } from "@/lib/exam-compose";

// 灵活组卷：预览产出的具体选题（questionId + 卷面分值），按数组顺序即卷面题序
const examSelectionItem = z.object({
  questionId: z.number().int().positive(),
  score: z.number().min(0.5).max(100),
});

export const createExamSchema = z
  .object({
    name: z.string().trim().min(1, "考试名称不能为空").max(100),
    type: z.enum(["EXAM", "PRACTICE"]),
    sourceType: z.enum(["PAPER", "BANKS"]).optional(),
    paperId: z.number().int().positive().optional(),
    bankId: z.number().int().positive().optional(),
    bankIds: z.array(z.number().int().positive()).min(1).max(50).optional(),
    subjectId: z.number().int().positive().nullable().optional(),
    subjectName: z.string().trim().max(60).nullable().optional(),
    allowRepeat: z.boolean().default(false),
    repeatLimit: z.number().int().min(1).nullable().optional(),
    deadline: z.string().nullable().optional(),
    timeLimitSec: z.number().int().min(60).nullable().optional(),
    shuffleQuestions: z.boolean().default(false),
    shuffleOptions: z.boolean().default(false),
    classIds: z.array(z.number().int().positive()).min(1, "至少选择一个班级"),
    defaultScore: z.number().min(0.5).max(100).default(1),
    selection: z.array(examSelectionItem).min(1).max(2000).optional(),
    blueprint: z
      .object({
        mode: z.enum(["WHOLE", "QUICK", "DETAILED"]),
        bankIds: z.array(z.number().int().positive()).optional(),
        rules: z.array(composeRuleSchema),
      })
      .optional(),
    saveAsPaper: z
      .object({
        enabled: z.boolean(),
        paperName: z.string().trim().max(100).optional(),
      })
      .optional(),
  })
  .superRefine((val, ctx) => {
    const mode = val.sourceType ?? (val.paperId ? "PAPER" : "BANKS");
    if (mode === "PAPER") {
      if (!val.paperId) {
        ctx.addIssue({ code: "custom", path: ["paperId"], message: "请选择标准试卷" });
      }
      if (val.bankIds?.length || val.bankId || val.selection?.length) {
        ctx.addIssue({
          code: "custom",
          path: ["sourceType"],
          message: "选择已有试卷时不能同时指定题库选题",
        });
      }
    } else if (!val.bankIds?.length && !val.bankId) {
      ctx.addIssue({ code: "custom", path: ["bankIds"], message: "请至少选择一个题库" });
    }
  });

export const updateExamSchema = z.object({
  name: z.string().trim().min(1, "考试名称不能为空").max(100).optional(),
  type: z.enum(["EXAM", "PRACTICE"]).optional(),
  subjectId: z.number().int().positive().nullable().optional(),
  subjectName: z.string().trim().max(60).nullable().optional(),
  classIds: z.array(z.number().int().positive()).min(1, "至少保留一个参与班级").optional(),
  allowRepeat: z.boolean().optional(),
  repeatLimit: z.number().int().min(1).nullable().optional(),
  deadline: z.string().nullable().optional(),
  timeLimitSec: z.number().int().min(60).nullable().optional(),
  shuffleQuestions: z.boolean().optional(),
  shuffleOptions: z.boolean().optional(),
});

export const copyExamSchema = z.object({
  name: z.string().trim().min(1, "考试名称不能为空").max(100),
  classIds: z.array(z.number().int().positive()).min(1, "至少选择一个班级"),
  deadline: z.string().nullable().optional(),
  timeLimitSec: z.number().int().min(60).nullable().optional(),
  allowRepeat: z.boolean().optional(),
  repeatLimit: z.number().int().min(1).nullable().optional(),
});

export const closeExamSchema = z.object({
  collectInProgress: z.boolean().default(true),
});

export const reopenExamSchema = z.object({
  deadline: z.string().nullable().optional(),
});

export type CreateExamInput = z.infer<typeof createExamSchema>;
export type UpdateExamInput = z.infer<typeof updateExamSchema>;
export type CopyExamInput = z.infer<typeof copyExamSchema>;
export type CloseExamInput = z.infer<typeof closeExamSchema>;
export type ReopenExamInput = z.infer<typeof reopenExamSchema>;
