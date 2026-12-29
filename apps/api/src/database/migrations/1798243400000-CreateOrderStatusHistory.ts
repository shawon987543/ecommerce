import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrderStatusHistory1798243400000
  implements MigrationInterface
{
  name = 'CreateOrderStatusHistory1798243400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "orderStatusHistory" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "orderId" uuid NOT NULL,
        "previousStatus" varchar(30),
        "newStatus" varchar(30) NOT NULL,
        "changedBy" uuid,
        "note" varchar(250),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_orderStatusHistory" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_orderStatusHistory_previousStatus"
          CHECK (
            "previousStatus" IS NULL OR "previousStatus" IN (
              'PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING',
              'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED'
            )
          ),
        CONSTRAINT "CHK_orderStatusHistory_newStatus"
          CHECK (
            "newStatus" IN (
              'PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING',
              'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED'
            )
          ),
        CONSTRAINT "FK_orderStatusHistory_order"
          FOREIGN KEY ("orderId") REFERENCES "order"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_orderStatusHistory_actor"
          FOREIGN KEY ("changedBy") REFERENCES "userAccount"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_orderStatusHistory_orderId_createdAt"
      ON "orderStatusHistory" ("orderId", "createdAt")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "IDX_orderStatusHistory_orderId_createdAt"
    `);
    await queryRunner.query(`
      DROP TABLE "orderStatusHistory"
    `);
  }
}
