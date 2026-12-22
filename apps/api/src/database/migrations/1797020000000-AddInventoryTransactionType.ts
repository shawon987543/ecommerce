import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInventoryTransactionType1797020000000 implements MigrationInterface {
  name = 'AddInventoryTransactionType1797020000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      ADD COLUMN "type" varchar(20) NOT NULL DEFAULT 'ADJUSTMENT'
    `);

    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      ADD CONSTRAINT "CHK_inventoryTransaction_type"
      CHECK ("type" IN ('ADJUSTMENT', 'REPLENISHMENT'))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      DROP CONSTRAINT "CHK_inventoryTransaction_type"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      DROP COLUMN "type"
    `);
  }
}
