import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderFulfillmentTimestamps1797025000000 implements MigrationInterface {
  name = 'AddOrderFulfillmentTimestamps1797025000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order"
      ADD COLUMN "shippedAt" TIMESTAMPTZ NULL,
      ADD COLUMN "deliveredAt" TIMESTAMPTZ NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order"
      DROP COLUMN "deliveredAt",
      DROP COLUMN "shippedAt"
    `);
  }
}
