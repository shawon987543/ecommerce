import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInventoryTransaction1797018000000 implements MigrationInterface {
  name = 'CreateInventoryTransaction1797018000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "inventoryTransaction" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "variantId" uuid NOT NULL,
        "quantityBefore" integer NOT NULL,
        "quantityAfter" integer NOT NULL,
        "change" integer NOT NULL,
        "reason" varchar(250) NOT NULL,
        "adjustedBy" uuid NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_inventoryTransaction_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_inventoryTransaction_quantities_non_negative"
          CHECK ("quantityBefore" >= 0 AND "quantityAfter" >= 0),
        CONSTRAINT "CHK_inventoryTransaction_change_nonzero" CHECK ("change" <> 0),
        CONSTRAINT "FK_inventoryTransaction_variantId"
          FOREIGN KEY ("variantId") REFERENCES "productVariant"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_inventoryTransaction_adjustedBy"
          FOREIGN KEY ("adjustedBy") REFERENCES "userAccount"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_inventoryTransaction_variantId_createdAt" ON "inventoryTransaction" ("variantId", "createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "IDX_inventoryTransaction_variantId_createdAt"`,
    );
    await queryRunner.query(`DROP TABLE "inventoryTransaction"`);
  }
}
