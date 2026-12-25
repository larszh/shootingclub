-- AlterTable
ALTER TABLE `BillingProfile` ADD COLUMN `familyDiscountFrom` INTEGER NOT NULL DEFAULT 2,
    ADD COLUMN `familyDiscountPercent` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `familyMaxCents` INTEGER NULL,
    ADD COLUMN `proRataJoin` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `proRataLeave` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE `FeeInvoice` ADD COLUMN `detail` VARCHAR(191) NULL;

