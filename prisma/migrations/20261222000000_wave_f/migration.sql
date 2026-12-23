-- AlterTable
ALTER TABLE `BillingProfile` ADD COLUMN `attachInvoicePdf` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `Booking` ADD COLUMN `priceRuleLabel` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `MailMessage` ADD COLUMN `attachRef` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `MatchResult` ADD COLUMN `hitsJson` TEXT NULL;

-- CreateTable
CREATE TABLE `BookingPriceRule` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `resourceId` VARCHAR(191) NULL,
    `name` VARCHAR(191) NOT NULL,
    `audience` VARCHAR(191) NOT NULL DEFAULT 'ALL',
    `weekdays` VARCHAR(191) NULL,
    `startTime` VARCHAR(191) NULL,
    `endTime` VARCHAR(191) NULL,
    `kind` VARCHAR(191) NOT NULL DEFAULT 'PERCENT',
    `value` INTEGER NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `BookingPriceRule_tenantId_isActive_idx`(`tenantId`, `isActive`),
    INDEX `BookingPriceRule_resourceId_idx`(`resourceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `BookingPriceRule` ADD CONSTRAINT `BookingPriceRule_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BookingPriceRule` ADD CONSTRAINT `BookingPriceRule_resourceId_fkey` FOREIGN KEY (`resourceId`) REFERENCES `Resource`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

