import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReturnRequests1797024000000 implements MigrationInterface {
  name = 'CreateReturnRequests1797024000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "returnRequest" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "orderId" uuid NOT NULL,
        "orderItemId" uuid NOT NULL,
        "requestedBy" uuid NOT NULL,
        "quantity" integer NOT NULL,
        "restockableQuantity" integer NOT NULL DEFAULT 0,
        "reason" varchar(500) NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'REQUESTED',
        "inspectionNotes" varchar(500),
        "reviewedBy" uuid,
        "inspectedBy" uuid,
        "reviewedAt" timestamptz,
        "inspectedAt" timestamptz,
        "restockedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_returnRequest" PRIMARY KEY ("id"),
        CONSTRAINT "FK_returnRequest_order"
          FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_returnRequest_orderItem"
          FOREIGN KEY ("orderItemId") REFERENCES "orderItem"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_returnRequest_requester"
          FOREIGN KEY ("requestedBy") REFERENCES "userAccount"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_returnRequest_reviewer"
          FOREIGN KEY ("reviewedBy") REFERENCES "userAccount"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_returnRequest_inspector"
          FOREIGN KEY ("inspectedBy") REFERENCES "userAccount"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_returnRequest_status"
          CHECK ("status" IN (
            'REQUESTED', 'APPROVED', 'REJECTED', 'INSPECTED', 'RESTOCKED', 'CLOSED'
          )),
        CONSTRAINT "CHK_returnRequest_quantity" CHECK ("quantity" > 0),
        CONSTRAINT "CHK_returnRequest_restockable"
          CHECK (
            "restockableQuantity" >= 0
            AND "restockableQuantity" <= "quantity"
          )
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_returnRequest_orderId_status"
      ON "returnRequest" ("orderId", "status")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_returnRequest_orderItemId_status"
      ON "returnRequest" ("orderItemId", "status")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "IDX_returnRequest_orderItemId_status"
    `);

    await queryRunner.query(`
      DROP INDEX "IDX_returnRequest_orderId_status"
    `);

    await queryRunner.query(`DROP TABLE "returnRequest"`);
  }
}
