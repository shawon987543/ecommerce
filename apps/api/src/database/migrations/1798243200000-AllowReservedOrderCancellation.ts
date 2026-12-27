import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowReservedOrderCancellation1798243200000 implements MigrationInterface {
  name = 'AllowReservedOrderCancellation1798243200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      DROP CONSTRAINT "CHK_inventoryTransaction_change_nonzero"
    `);
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      ADD CONSTRAINT "CHK_inventoryTransaction_change_nonzero"
      CHECK (
        "change" <> 0
        OR "type" IN ('RESERVATION', 'RESERVATION_RELEASE')
        OR (
          "type" = 'ORDER_CANCELLATION'
          AND "reservedQuantityBefore" IS NOT NULL
          AND "reservedQuantityAfter" IS NOT NULL
          AND "reservedQuantityAfter" < "reservedQuantityBefore"
        )
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      DROP CONSTRAINT "CHK_inventoryTransaction_change_nonzero"
    `);
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      ADD CONSTRAINT "CHK_inventoryTransaction_change_nonzero"
      CHECK (
        "change" <> 0
        OR "type" IN ('RESERVATION', 'RESERVATION_RELEASE')
      )
    `);
  }
}
