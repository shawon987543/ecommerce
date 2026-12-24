import { MigrationInterface, QueryRunner } from 'typeorm';

export class AllowZeroChangeForReservations1797031000000 implements MigrationInterface {
  name = 'AllowZeroChangeForReservations1797031000000';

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
      CHECK ("change" <> 0)
    `);
  }
}
