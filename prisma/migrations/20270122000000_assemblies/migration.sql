-- CreateTable
CREATE TABLE `Assembly` (
    `id` VARCHAR(191) NOT NULL,
    `tenantId` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NOT NULL,
    `votingStatuses` VARCHAR(191) NOT NULL DEFAULT 'ACTIVE,HONORARY',
    `chair` VARCHAR(191) NULL,
    `secretary` VARCHAR(191) NULL,
    `counters` VARCHAR(191) NULL,
    `agendaPublishedAt` DATETIME(3) NULL,
    `minutesPublishedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Assembly_eventId_key`(`eventId`),
    INDEX `Assembly_tenantId_idx`(`tenantId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AssemblyItem` (
    `id` VARCHAR(191) NOT NULL,
    `assemblyId` VARCHAR(191) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `kind` VARCHAR(191) NOT NULL DEFAULT 'INFO',
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `minutes` TEXT NULL,
    `majority` VARCHAR(191) NOT NULL DEFAULT 'PRESENT',
    `yes` INTEGER NULL,
    `no` INTEGER NULL,
    `abstain` INTEGER NULL,
    `presentCount` INTEGER NULL,
    `result` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `AssemblyItem_assemblyId_sortOrder_idx`(`assemblyId`, `sortOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AssemblyAttendee` (
    `id` VARCHAR(191) NOT NULL,
    `assemblyId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NULL,
    `guestName` VARCHAR(191) NULL,
    `state` VARCHAR(191) NOT NULL DEFAULT 'PRESENT',
    `canVote` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AssemblyAttendee_userId_idx`(`userId`),
    UNIQUE INDEX `AssemblyAttendee_assemblyId_userId_key`(`assemblyId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Assembly` ADD CONSTRAINT `Assembly_tenantId_fkey` FOREIGN KEY (`tenantId`) REFERENCES `Tenant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Assembly` ADD CONSTRAINT `Assembly_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssemblyItem` ADD CONSTRAINT `AssemblyItem_assemblyId_fkey` FOREIGN KEY (`assemblyId`) REFERENCES `Assembly`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssemblyAttendee` ADD CONSTRAINT `AssemblyAttendee_assemblyId_fkey` FOREIGN KEY (`assemblyId`) REFERENCES `Assembly`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AssemblyAttendee` ADD CONSTRAINT `AssemblyAttendee_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

