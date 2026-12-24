import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowOrderInventoryTransactionTypes1797032000000 implements MigrationInterface {
  name = 'AllowOrderInventoryTransactionTypes1797032000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      DROP CONSTRAINT "CHK_inventoryTransaction_type"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      ADD CONSTRAINT "CHK_inventoryTransaction_type"
      CHECK (
        "type" IN (
          'ADJUSTMENT',
          'REPLENISHMENT',
          'ORDER_DEDUCTION',
          'RESERVATION',
          'RESERVATION_RELEASE',
          'ORDER_CANCELLATION',
          'RETURN_RESTOCK'
        )
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      DROP CONSTRAINT "CHK_inventoryTransaction_type"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      ADD CONSTRAINT "CHK_inventoryTransaction_type"
      CHECK ("type" IN ('ADJUSTMENT', 'REPLENISHMENT'))
    `);
  }
}
