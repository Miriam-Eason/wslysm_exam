-- 题库与试卷库统一共享模型：系部群组共享 + 个人协作成员（无损迁移存量 DEPARTMENT 资源）

-- CreateTable
CREATE TABLE `QuestionBankMember` (
    `bankId` INTEGER NOT NULL,
    `teacherId` INTEGER NOT NULL,
    `role` ENUM('MANAGER', 'VIEWER') NOT NULL DEFAULT 'VIEWER',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `QuestionBankMember_teacherId_idx`(`teacherId`),
    PRIMARY KEY (`bankId`, `teacherId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `QuestionBankDepartmentShare` (
    `bankId` INTEGER NOT NULL,
    `departmentId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `QuestionBankDepartmentShare_departmentId_idx`(`departmentId`),
    PRIMARY KEY (`bankId`, `departmentId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaperMember` (
    `paperId` INTEGER NOT NULL,
    `teacherId` INTEGER NOT NULL,
    `role` ENUM('MANAGER', 'VIEWER') NOT NULL DEFAULT 'VIEWER',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PaperMember_teacherId_idx`(`teacherId`),
    PRIMARY KEY (`paperId`, `teacherId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PaperDepartmentShare` (
    `paperId` INTEGER NOT NULL,
    `departmentId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PaperDepartmentShare_departmentId_idx`(`departmentId`),
    PRIMARY KEY (`paperId`, `departmentId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `QuestionBankMember` ADD CONSTRAINT `QuestionBankMember_bankId_fkey` FOREIGN KEY (`bankId`) REFERENCES `QuestionBank`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuestionBankMember` ADD CONSTRAINT `QuestionBankMember_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `Teacher`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuestionBankDepartmentShare` ADD CONSTRAINT `QuestionBankDepartmentShare_bankId_fkey` FOREIGN KEY (`bankId`) REFERENCES `QuestionBank`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QuestionBankDepartmentShare` ADD CONSTRAINT `QuestionBankDepartmentShare_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaperMember` ADD CONSTRAINT `PaperMember_paperId_fkey` FOREIGN KEY (`paperId`) REFERENCES `Paper`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaperMember` ADD CONSTRAINT `PaperMember_teacherId_fkey` FOREIGN KEY (`teacherId`) REFERENCES `Teacher`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaperDepartmentShare` ADD CONSTRAINT `PaperDepartmentShare_paperId_fkey` FOREIGN KEY (`paperId`) REFERENCES `Paper`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PaperDepartmentShare` ADD CONSTRAINT `PaperDepartmentShare_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing DEPARTMENT visibility resources to DepartmentShare tables
INSERT INTO `QuestionBankDepartmentShare` (`bankId`, `departmentId`, `createdAt`)
SELECT `id`, `departmentId`, CURRENT_TIMESTAMP(3)
FROM `QuestionBank`
WHERE `visibility` = 'DEPARTMENT' AND `departmentId` IS NOT NULL;

INSERT INTO `PaperDepartmentShare` (`paperId`, `departmentId`, `createdAt`)
SELECT `id`, `departmentId`, CURRENT_TIMESTAMP(3)
FROM `Paper`
WHERE `visibility` = 'DEPARTMENT' AND `departmentId` IS NOT NULL AND `deletedAt` IS NULL;

-- CreateIndex (must precede dropping composite visibility indexes to keep FK departmentId indexed)
CREATE INDEX `QuestionBank_departmentId_idx` ON `QuestionBank`(`departmentId`);

-- CreateIndex
CREATE INDEX `Paper_departmentId_deletedAt_idx` ON `Paper`(`departmentId`, `deletedAt`);

-- DropIndex
DROP INDEX `QuestionBank_departmentId_visibility_idx` ON `QuestionBank`;

-- DropIndex
DROP INDEX `Paper_departmentId_visibility_deletedAt_idx` ON `Paper`;

-- AlterTable
ALTER TABLE `QuestionBank` DROP COLUMN `visibility`;

-- AlterTable
ALTER TABLE `Paper` DROP COLUMN `visibility`;
