-- AlterTable
ALTER TABLE `PaymentRefund` ADD COLUMN `toDebtors` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `FeeInvoice` ADD COLUMN `paidCents` INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `FeePayment` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `feeInvoiceId` VARCHAR(191) NOT NULL,
    `amountCents` INTEGER NOT NULL,
    `paidAt` DATETIME(3) NOT NULL,
    `method` VARCHAR(191) NOT NULL DEFAULT 'BANK',
    `note` VARCHAR(191) NULL,
    `importKey` VARCHAR(191) NULL,
    `paymentId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdByName` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `FeePayment_paymentId_key`(`paymentId`),
    INDEX `FeePayment_feeInvoiceId_idx`(`feeInvoiceId`),
    UNIQUE INDEX `FeePayment_tenantId_importKey_key`(`tenantId`, `importKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `FeePayment` ADD CONSTRAINT `FeePayment_feeInvoiceId_fkey` FOREIGN KEY (`feeInvoiceId`) REFERENCES `FeeInvoice`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FeePayment` ADD CONSTRAINT `FeePayment_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `Payment`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

