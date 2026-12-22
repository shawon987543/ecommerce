import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReservedVariantStock1797019000000 implements MigrationInterface {
  name = 'AddReservedVariantStock1797019000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "productVariant"
      ADD COLUMN "reservedStockQuantity" integer NOT NULL DEFAULT 0
    `);
    await queryRunner.query(`
      ALTER TABLE "productVariant"
      ADD CONSTRAINT "CHK_productVariant_reservedStockQuantity_non_negative"
      CHECK ("reservedStockQuantity" >= 0)
    `);
    await queryRunner.query(`
      ALTER TABLE "productVariant"
      ADD CONSTRAINT "CHK_productVariant_reservedStockQuantity_not_exceed_stock"
      CHECK ("reservedStockQuantity" <= "stockQuantity")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "productVariant"
      DROP CONSTRAINT "CHK_productVariant_reservedStockQuantity_not_exceed_stock"
    `);
    await queryRunner.query(`
      ALTER TABLE "productVariant"
      DROP CONSTRAINT "CHK_productVariant_reservedStockQuantity_non_negative"
    `);
    await queryRunner.query(`
      ALTER TABLE "productVariant"
      DROP COLUMN "reservedStockQuantity"
    `);
  }
}
