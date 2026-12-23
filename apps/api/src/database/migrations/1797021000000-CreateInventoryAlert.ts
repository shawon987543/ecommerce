import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInventoryAlert1797021000000 implements MigrationInterface {
  name = 'CreateInventoryAlert1797021000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "inventoryAlert" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "variantId" uuid NOT NULL,
        "severity" varchar(20) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "availableStock" integer NOT NULL,
        "threshold" integer NOT NULL,
        "readAt" timestamptz,
        "resolvedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_inventoryAlert" PRIMARY KEY ("id"),
        CONSTRAINT "FK_inventoryAlert_variant"
          FOREIGN KEY ("variantId") REFERENCES "productVariant"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_inventoryAlert_severity"
          CHECK ("severity" IN ('LOW_STOCK', 'OUT_OF_STOCK')),
        CONSTRAINT "CHK_inventoryAlert_status"
          CHECK ("status" IN ('ACTIVE', 'RESOLVED')),
        CONSTRAINT "CHK_inventoryAlert_availableStock" CHECK ("availableStock" >= 0),
        CONSTRAINT "CHK_inventoryAlert_threshold" CHECK ("threshold" >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inventoryAlert_status_createdAt"
      ON "inventoryAlert" ("status", "createdAt" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_inventoryAlert_variantId" ON "inventoryAlert" ("variantId")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_inventoryAlert_active_variant"
      ON "inventoryAlert" ("variantId") WHERE "status" = 'ACTIVE'
    `);

    // Create alerts for variants that are already low or out of stock.
    await queryRunner.query(`
      INSERT INTO "inventoryAlert" ("variantId", "severity", "status", "availableStock", "threshold")
      SELECT
        variant."id",
        CASE WHEN variant."stockQuantity" - variant."reservedStockQuantity" = 0
          THEN 'OUT_OF_STOCK' ELSE 'LOW_STOCK' END,
        'ACTIVE',
        variant."stockQuantity" - variant."reservedStockQuantity",
        variant."lowStockThreshold"
      FROM "productVariant" variant
      WHERE variant."isActive" = TRUE AND (
        variant."stockQuantity" - variant."reservedStockQuantity" = 0 OR (
          variant."lowStockThreshold" > 0 AND
          variant."stockQuantity" - variant."reservedStockQuantity" <= variant."lowStockThreshold"
        )
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_inventoryAlert_active_variant"`);
    await queryRunner.query(`DROP INDEX "IDX_inventoryAlert_variantId"`);
    await queryRunner.query(`DROP INDEX "IDX_inventoryAlert_status_createdAt"`);
    await queryRunner.query(`DROP TABLE "inventoryAlert"`);
  }
}
