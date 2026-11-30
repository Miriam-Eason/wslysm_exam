-- CreateTable
CREATE TABLE `SelfPracticeLog` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NOT NULL,
    `questionId` INTEGER NOT NULL,
    `bankId` INTEGER NOT NULL,
    `subjectId` INTEGER NULL,
    `isCorrect` BOOLEAN NOT NULL,
    `durationSec` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `SelfPracticeLog_studentId_createdAt_idx`(`studentId`, `createdAt`),
    INDEX `SelfPracticeLog_bankId_createdAt_idx`(`bankId`, `createdAt`),
    INDEX `SelfPracticeLog_subjectId_createdAt_idx`(`subjectId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `SelfPracticeLog` ADD CONSTRAINT `SelfPracticeLog_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `Student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SelfPracticeLog` ADD CONSTRAINT `SelfPracticeLog_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `Question`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SelfPracticeLog` ADD CONSTRAINT `SelfPracticeLog_bankId_fkey` FOREIGN KEY (`bankId`) REFERENCES `QuestionBank`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SelfPracticeLog` ADD CONSTRAINT `SelfPracticeLog_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
