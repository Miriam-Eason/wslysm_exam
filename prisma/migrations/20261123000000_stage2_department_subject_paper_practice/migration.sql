-- AlterTable
ALTER TABLE `Exam` ADD COLUMN `paperId` INTEGER NULL,
    ADD COLUMN `subjectId` INTEGER NULL;

-- AlterTable
ALTER TABLE `ExamQuestion` ADD COLUMN `sourceBankId` INTEGER NULL,
    ADD COLUMN `sourceBankName` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `QuestionBank` ADD COLUMN `allowSelfPractice` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `copiedFromId` INTEGER NULL,
    ADD COLUMN `copiedFromTeacherName` VARCHAR(191) NULL,
    ADD COLUMN `departmentId` INTEGER NULL,
    ADD COLUMN `isPinned` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `subjectId` INTEGER NULL,
    ADD COLUMN `visibility` ENUM('PRIVATE', 'DEPARTMENT') NOT NULL DEFAULT 'DEPARTMENT';

-- AlterTable
ALTER TABLE `Teacher` ADD COLUMN `departmentId` INTEGER NULL;

-- CreateTable
CREATE TABLE `Department` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(80) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Department_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Subject` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `departmentId` INTEGER NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `color` VARCHAR(20) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdBy` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Subject_departmentId_idx`(`departmentId`),
    UNIQUE INDEX `Subject_departmentId_name_key`(`departmentId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TeacherSavedBank` (
    `teacherId` INTEGER NOT NULL,
    `bankId` INTEGER NOT NULL,
    `isPinned` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TeacherSavedBank_teacherId_isPinned_idx`(`teacherId`, `isPinned`),
    PRIMARY KEY (`teacherId`, `bankId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Paper` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `departmentId` INTEGER NULL,
    `subjectId` INTEGER NULL,
    `createdBy` INTEGER NOT NULL,
    `visibility` ENUM('PRIVATE', 'DEPARTMENT') NOT NULL DEFAULT 'DEPARTMENT',
    `isPinned` BOOLEAN NOT NULL DEFAULT false,
    `blueprint` JSON NULL,
    `copiedFromId` INTEGER NULL,
    `copiedFromTeacherName` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `Paper_createdBy_deletedAt_idx`(`createdBy`, `deletedAt`),
    INDEX `Paper_departmentId_visibility_deletedAt_idx`(`departmentId`, `visibility`, `deletedAt`),
    INDEX `Paper_subjectId_idx`(`subjectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaperQuestion` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `paperId` INTEGER NOT NULL,
    `sourceId` INTEGER NULL,
    `sourceBankId` INTEGER NULL,
    `sourceBankName` VARCHAR(191) NULL,
    `order` INTEGER NOT NULL,
    `score` DOUBLE NOT NULL,
    `type` ENUM('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK') NOT NULL,
    `stem` TEXT NOT NULL,
    `options` JSON NULL,
    `answer` JSON NOT NULL,
    `analysis` TEXT NULL,

    INDEX `PaperQuestion_paperId_order_idx`(`paperId`, `order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TeacherSavedPaper` (
    `teacherId` INTEGER NOT NULL,
    `paperId` INTEGER NOT NULL,
    `isPinned` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TeacherSavedPaper_teacherId_isPinned_idx`(`teacherId`, `isPinned`),
    PRIMARY KEY (`teacherId`, `paperId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `StudentQuestionProgress` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `studentId` INTEGER NOT NULL,
    `questionId` INTEGER NOT NULL,
    `subjectId` INTEGER NULL,
    `attemptCount` INTEGER NOT NULL DEFAULT 0,
    `correctCount` INTEGER NOT NULL DEFAULT 0,
    `lastChosen` JSON NULL,
    `lastResult` BOOLEAN NULL,
    `isMastered` BOOLEAN NOT NULL DEFAULT false,
    `isFlagged` BOOLEAN NOT NULL DEFAULT false,
    `lastPracticedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `StudentQuestionProgress_studentId_subjectId_isMastered_idx`(`studentId`, `subjectId`, `isMastered`),
    UNIQUE INDEX `StudentQuestionProgress_studentId_questionId_key`(`studentId`, `questionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Exam_subjectId_idx` ON `Exam`(`subjectId`);

-- CreateIndex
CREATE INDEX `Exam_paperId_idx` ON `Exam`(`paperId`);

-- CreateIndex
CREATE INDEX `Exam_createdBy_deletedAt_idx` ON `Exam`(`createdBy`, `deletedAt`);

-- CreateIndex
CREATE INDEX `QuestionBank_createdBy_isPinned_idx` ON `QuestionBank`(`createdBy`, `isPinned`);

-- CreateIndex
CREATE INDEX `QuestionBank_departmentId_visibility_idx` ON `QuestionBank`(`departmentId`, `visibility`);

-- CreateIndex
CREATE INDEX `QuestionBank_subjectId_idx` ON `QuestionBank`(`subjectId`);

-- CreateIndex
CREATE INDEX `Teacher_departmentId_idx` ON `Teacher`(`departmentId`);

-- AddForeignKey
ALTER TABLE `Subject` ADD CONSTRAINT `Subject_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Subject` ADD CONSTRAINT `Subject_createdBy_fkey` FOREIGN KEY (`createdBy`) REFERENCES `Teacher`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Teacher` ADD CONSTRAINT `Teacher_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuestionBank` ADD CONSTRAINT `QuestionBank_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuestionBank` ADD CONSTRAINT `QuestionBank_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherSavedBank` ADD CONSTRAINT `TeacherSavedBank_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `Teacher`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherSavedBank` ADD CONSTRAINT `TeacherSavedBank_bankId_fkey` FOREIGN KEY (`bankId`) REFERENCES `QuestionBank`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Paper` ADD CONSTRAINT `Paper_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Paper` ADD CONSTRAINT `Paper_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Paper` ADD CONSTRAINT `Paper_createdBy_fkey` FOREIGN KEY (`createdBy`) REFERENCES `Teacher`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaperQuestion` ADD CONSTRAINT `PaperQuestion_paperId_fkey` FOREIGN KEY (`paperId`) REFERENCES `Paper`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherSavedPaper` ADD CONSTRAINT `TeacherSavedPaper_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `Teacher`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TeacherSavedPaper` ADD CONSTRAINT `TeacherSavedPaper_paperId_fkey` FOREIGN KEY (`paperId`) REFERENCES `Paper`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Exam` ADD CONSTRAINT `Exam_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Exam` ADD CONSTRAINT `Exam_paperId_fkey` FOREIGN KEY (`paperId`) REFERENCES `Paper`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StudentQuestionProgress` ADD CONSTRAINT `StudentQuestionProgress_studentId_fkey` FOREIGN KEY (`studentId`) REFERENCES `Student`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StudentQuestionProgress` ADD CONSTRAINT `StudentQuestionProgress_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `Question`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `StudentQuestionProgress` ADD CONSTRAINT `StudentQuestionProgress_subjectId_fkey` FOREIGN KEY (`subjectId`) REFERENCES `Subject`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
