import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInventoryMovementKey1797023000000 implements MigrationInterface {
  name = 'AddInventoryMovementKey1797023000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      ADD COLUMN "movementKey" varchar(150)
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_inventoryTransaction_movementKey"
      ON "inventoryTransaction" ("movementKey")
      WHERE "movementKey" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "UQ_inventoryTransaction_movementKey"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
      DROP COLUMN "movementKey"
    `);
  }
}
