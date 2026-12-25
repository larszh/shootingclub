-- AlterTable
ALTER TABLE `EventRsvp` ADD COLUMN `waitlistedAt` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `EventGuest` ADD COLUMN `waitlistedAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `TrashItem` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `entityId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `payloadJson` LONGTEXT NOT NULL,
    `ownerId` VARCHAR(191) NULL,
    `deletedById` VARCHAR(191) NULL,
    `deletedByName` VARCHAR(191) NULL,
    `deletedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,

    INDEX `TrashItem_tenantId_kind_deletedAt_idx`(`tenantId`, `kind`, `deletedAt`),
    INDEX `TrashItem_expiresAt_idx`(`expiresAt`),
    UNIQUE INDEX `TrashItem_kind_entityId_key`(`kind`, `entityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TrashItem` ADD CONSTRAINT `TrashItem_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

