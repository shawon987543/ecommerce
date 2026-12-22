import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProductVariantStock1797017000000 implements MigrationInterface {
  name = 'AddProductVariantStock1797017000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "productVariant"
      ADD COLUMN "stockQuantity" integer NOT NULL DEFAULT 0,
      ADD COLUMN "lowStockThreshold" integer NOT NULL DEFAULT 5
    `);

    await queryRunner.query(`
      ALTER TABLE "productVariant"
      ADD CONSTRAINT "CHK_productVariant_stockQuantity_non_negative"
      CHECK ("stockQuantity" >= 0)
    `);

    await queryRunner.query(`
      ALTER TABLE "productVariant"
      ADD CONSTRAINT "CHK_productVariant_lowStockThreshold_non_negative"
      CHECK ("lowStockThreshold" >= 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "productVariant"
      DROP CONSTRAINT "CHK_productVariant_lowStockThreshold_non_negative"
    `);

    await queryRunner.query(`
      ALTER TABLE "productVariant"
      DROP CONSTRAINT "CHK_productVariant_stockQuantity_non_negative"
    `);

    await queryRunner.query(`
      ALTER TABLE "productVariant"
      DROP COLUMN "lowStockThreshold",
      DROP COLUMN "stockQuantity"
    `);
  }
}
