// 课程章节管理入参校验（创建 / 重命名与排序 / 拖拽重排 / 合并）
import { z } from "zod";

export const createChapterSchema = z.object({
  name: z.string().trim().min(1, "章节名称不能为空").max(100, "章节名称最多 100 字"),
});

export const updateChapterSchema = z
  .object({
    name: z.string().trim().min(1, "章节名称不能为空").max(100, "章节名称最多 100 字").optional(),
    sortOrder: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  })
  .refine((v) => v.name !== undefined || v.sortOrder !== undefined, {
    message: "请至少提供需要更新的章节名称或排序值",
  });

export const reorderChaptersSchema = z.object({
  chapterIds: z
    .array(z.number().int().positive("无效的章节 ID"))
    .min(1, "请提供至少一个章节")
    .max(1000),
});

export const mergeChaptersSchema = z.object({
  targetChapterId: z.number().int().positive("请选择目标章节"),
  sourceChapterIds: z
    .array(z.number().int().positive("无效的源章节 ID"))
    .min(1, "至少选择一个待合并章节")
    .max(500),
});
