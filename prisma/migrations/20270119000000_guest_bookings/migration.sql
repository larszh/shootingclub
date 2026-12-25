-- AlterTable
ALTER TABLE `BookingSettings` ADD COLUMN `guestApproval` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `guestEnabled` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `guestInfo` TEXT NULL,
    ADD COLUMN `guestOnline` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `guestOnsite` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `guestToken` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `Resource` ADD COLUMN `guestBookable` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `Booking` ADD COLUMN `guestAnonymizedAt` DATETIME(3) NULL,
    ADD COLUMN `guestEmail` VARCHAR(191) NULL,
    ADD COLUMN `guestLocale` VARCHAR(191) NULL,
    ADD COLUMN `guestName` VARCHAR(191) NULL,
    ADD COLUMN `guestPhone` VARCHAR(191) NULL,
    ADD COLUMN `guestToken` VARCHAR(191) NULL,
    ADD COLUMN `payBy` DATETIME(3) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `BookingSettings_guestToken_key` ON `BookingSettings`(`guestToken`);

-- CreateIndex
CREATE UNIQUE INDEX `Booking_guestToken_key` ON `Booking`(`guestToken`);

-- CreateIndex
CREATE INDEX `Booking_tenantId_guestEmail_idx` ON `Booking`(`tenantId`, `guestEmail`);

