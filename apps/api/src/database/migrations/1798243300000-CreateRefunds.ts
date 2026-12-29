import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateRefunds1798243300000 implements MigrationInterface {
  name = 'CreateRefunds1798243300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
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
          'PARTIALLY_REFUNDED',
          'REFUNDED'
        )
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "refund" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "orderId" uuid NOT NULL,
        "returnRequestId" uuid,
        "amount" numeric(12,2) NOT NULL,
        "reason" varchar(500) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "refundMethod" varchar(30),
        "transactionReference" varchar(120),
        "processedBy" uuid,
        "failureReason" varchar(500),
        "processedAt" timestamptz,
        "completedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_refund" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_refund_status"
          CHECK ("status" IN ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED')),
        CONSTRAINT "CHK_refund_amount"
          CHECK ("amount" > 0),
        CONSTRAINT "FK_refund_order"
          FOREIGN KEY ("orderId") REFERENCES "order"("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_refund_returnRequest"
          FOREIGN KEY ("returnRequestId") REFERENCES "returnRequest"("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_refund_processor"
          FOREIGN KEY ("processedBy") REFERENCES "userAccount"("id")
          ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_refund_orderId_status"
      ON "refund" ("orderId", "status")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_refund_returnRequestId"
      ON "refund" ("returnRequestId")
      WHERE "returnRequestId" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_refund_returnRequestId"`);
    await queryRunner.query(`DROP INDEX "IDX_refund_orderId_status"`);
    await queryRunner.query(`DROP TABLE "refund"`);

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
}
