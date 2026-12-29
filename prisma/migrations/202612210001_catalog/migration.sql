-- CreateTable
CREATE TABLE `Brand` (
    `id` VARCHAR(64) NOT NULL,
    `name` VARCHAR(191) NOT NULL,

    INDEX `Brand_name_idx`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Perfume` (
    `id` VARCHAR(191) NOT NULL,
    `externalId` VARCHAR(191) NULL,
    `name` VARCHAR(191) NOT NULL,
    `brandId` VARCHAR(64) NOT NULL,
    `year` INTEGER NULL,
    `gender` VARCHAR(32) NOT NULL,
    `type` VARCHAR(96) NOT NULL,
    `families` JSON NOT NULL,
    `notes` JSON NOT NULL,
    `description` TEXT NOT NULL,
    `source` TEXT NOT NULL,
    `image` VARCHAR(96) NULL,
    `position` INTEGER NOT NULL,
    `searchText` TEXT NOT NULL,
    `original` JSON NULL,
    `importedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Perfume_externalId_key`(`externalId`),
    INDEX `Perfume_position_idx`(`position`),
    INDEX `Perfume_brandId_name_idx`(`brandId`, `name`),
    INDEX `Perfume_year_idx`(`year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Perfume` ADD CONSTRAINT `Perfume_brandId_fkey` FOREIGN KEY (`brandId`) REFERENCES `Brand`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
