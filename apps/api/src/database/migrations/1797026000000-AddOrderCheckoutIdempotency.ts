import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOrderCheckoutIdempotency1797026000000 implements MigrationInterface {
  name = 'AddOrderCheckoutIdempotency1797026000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "order"
        ADD COLUMN "checkoutKey" varchar(100),
        ADD COLUMN "checkoutFingerprint" varchar(64)
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_order_userId_checkoutKey"
      ON "order" ("userId", "checkoutKey")
    `);

    // The initial order migration did not include REFUND_PENDING.
    await queryRunner.query(`
      ALTER TABLE "order"
      DROP CONSTRAINT "CHK_order_paymentStatus"
    `);

    await queryRunner.query(`
      ALTER TABLE "order"
      ADD CONSTRAINT "CHK_order_paymentStatus"
      CHECK (
        "paymentStatus" IN (
          'PENDING',
          'PAID',
          'FAILED',
          'REFUND_PENDING',
          'REFUNDED'
        )
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "UQ_order_userId_checkoutKey"
    `);

    await queryRunner.query(`
      ALTER TABLE "order"
      DROP COLUMN "checkoutFingerprint",
      DROP COLUMN "checkoutKey"
    `);

    await queryRunner.query(`
      ALTER TABLE "order"
      DROP CONSTRAINT "CHK_order_paymentStatus"
    `);

    await queryRunner.query(`
      ALTER TABLE "order"
      ADD CONSTRAINT "CHK_order_paymentStatus"
      CHECK (
        "paymentStatus" IN (
          'PENDING',
          'PAID',
          'FAILED',
          'REFUNDED'
        )
      )
    `);
  }
}
