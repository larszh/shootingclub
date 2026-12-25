-- AlterTable
ALTER TABLE `Payment` ADD COLUMN `eventGuestId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Event` ADD COLUMN `guestPriceCents` INTEGER NULL;

-- AlterTable
ALTER TABLE `EventGuest` ADD COLUMN `currency` VARCHAR(191) NOT NULL DEFAULT 'CHF',
    ADD COLUMN `unitPriceCents` INTEGER NULL;

-- AlterTable
ALTER TABLE `AccountingSettings` ADD COLUMN `eventAccount` VARCHAR(191) NOT NULL DEFAULT '3500';

-- CreateTable
CREATE TABLE `EventGuestCash` (
    `id` VARCHAR(191) NOT NULL,
    `guestId` VARCHAR(191) NOT NULL,
    `amountCents` INTEGER NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdByName` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EventGuestCash_guestId_idx`(`guestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `Payment_eventGuestId_idx` ON `Payment`(`eventGuestId`);

-- AddForeignKey
ALTER TABLE `EventGuestCash` ADD CONSTRAINT `EventGuestCash_guestId_fkey` FOREIGN KEY (`guestId`) REFERENCES `EventGuest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_eventGuestId_fkey` FOREIGN KEY (`eventGuestId`) REFERENCES `EventGuest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

