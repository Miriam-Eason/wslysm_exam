-- Phase 2: 清理历史并发保存导致的 AnswerItem 重复记录（保留每组 id 最大行，不修改 Attempt.score），并补充高频查询索引
DELETE ai1 FROM `AnswerItem` ai1
INNER JOIN `AnswerItem` ai2
  ON ai1.`attemptId` = ai2.`attemptId`
 AND ai1.`examQuestionId` = ai2.`examQuestionId`
 AND ai1.`id` < ai2.`id`;

-- CreateIndex
CREATE UNIQUE INDEX `AnswerItem_attemptId_examQuestionId_key` ON `AnswerItem`(`attemptId`, `examQuestionId`);

-- CreateIndex
CREATE INDEX `ExamQuestion_examId_order_idx` ON `ExamQuestion`(`examId`, `order`);

-- CreateIndex
CREATE INDEX `Attempt_examId_status_idx` ON `Attempt`(`examId`, `status`);

-- CreateIndex
CREATE INDEX `Question_bankId_chapterId_idx` ON `Question`(`bankId`, `chapterId`);
