import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateOrders1797022000000 implements MigrationInterface {
  name = 'CreateOrders1797022000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "order" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "orderNumber" varchar(40) NOT NULL,
        "userId" uuid NOT NULL,
        "status" varchar(30) NOT NULL DEFAULT 'PENDING_PAYMENT',
        "paymentStatus" varchar(20) NOT NULL DEFAULT 'PENDING',
        "paymentMethod" varchar(20) NOT NULL,
        "subtotal" numeric(12,2) NOT NULL,
        "shippingCost" numeric(12,2) NOT NULL DEFAULT 0,
        "total" numeric(12,2) NOT NULL,
        "reservationExpiresAt" timestamptz,
        "paidAt" timestamptz,
        "cancelledAt" timestamptz,
        "recipientName" varchar(150) NOT NULL,
        "phoneNumber" varchar(20) NOT NULL,
        "addressLine1" varchar(255) NOT NULL,
        "addressLine2" varchar(255),
        "city" varchar(100) NOT NULL,
        "state" varchar(100),
        "postalCode" varchar(20) NOT NULL,
        "country" varchar(100) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_order" PRIMARY KEY ("id"),
        CONSTRAINT "FK_order_user"
          FOREIGN KEY ("userId") REFERENCES "userAccount"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_order_status"
          CHECK ("status" IN (
            'PENDING_PAYMENT', 'CONFIRMED', 'PROCESSING',
            'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED'
          )),
        CONSTRAINT "CHK_order_paymentStatus"
          CHECK ("paymentStatus" IN ('PENDING', 'PAID', 'FAILED', 'REFUNDED')),
        CONSTRAINT "CHK_order_paymentMethod"
          CHECK ("paymentMethod" IN ('COD', 'ONLINE')),
        CONSTRAINT "CHK_order_subtotal" CHECK ("subtotal" >= 0),
        CONSTRAINT "CHK_order_shippingCost" CHECK ("shippingCost" >= 0),
        CONSTRAINT "CHK_order_total" CHECK ("total" >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_order_orderNumber"
      ON "order" ("orderNumber")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_order_userId_createdAt"
      ON "order" ("userId", "createdAt" DESC)
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_order_status_reservationExpiresAt"
      ON "order" ("status", "reservationExpiresAt")
      WHERE "reservationExpiresAt" IS NOT NULL
    `);

    await queryRunner.query(`
      CREATE TABLE "orderItem" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "orderId" uuid NOT NULL,
        "productId" uuid NOT NULL,
        "variantId" uuid NOT NULL,
        "productName" varchar(180) NOT NULL,
        "variantName" varchar(100) NOT NULL,
        "sku" varchar(100) NOT NULL,
        "quantity" integer NOT NULL,
        "unitPrice" numeric(12,2) NOT NULL,
        "subtotal" numeric(12,2) NOT NULL,

        CONSTRAINT "PK_orderItem" PRIMARY KEY ("id"),
        CONSTRAINT "FK_orderItem_order"
          FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_orderItem_product"
          FOREIGN KEY ("productId") REFERENCES "product"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_orderItem_variant"
          FOREIGN KEY ("variantId") REFERENCES "productVariant"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_orderItem_quantity" CHECK ("quantity" > 0),
        CONSTRAINT "CHK_orderItem_unitPrice" CHECK ("unitPrice" >= 0),
        CONSTRAINT "CHK_orderItem_subtotal" CHECK ("subtotal" >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_orderItem_orderId" ON "orderItem" ("orderId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_orderItem_variantId" ON "orderItem" ("variantId")
    `);

    // Link automated inventory movements to orders and order items.
    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
        ALTER COLUMN "adjustedBy" DROP NOT NULL,
        ADD COLUMN "orderId" uuid,
        ADD COLUMN "orderItemId" uuid,
        ADD COLUMN "reservedQuantityBefore" integer,
        ADD COLUMN "reservedQuantityAfter" integer
    `);

    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
        ADD CONSTRAINT "FK_inventoryTransaction_order"
          FOREIGN KEY ("orderId") REFERENCES "order"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "FK_inventoryTransaction_orderItem"
          FOREIGN KEY ("orderItemId") REFERENCES "orderItem"("id") ON DELETE RESTRICT,
        ADD CONSTRAINT "CHK_inventoryTransaction_reservedBefore"
          CHECK ("reservedQuantityBefore" IS NULL OR "reservedQuantityBefore" >= 0),
        ADD CONSTRAINT "CHK_inventoryTransaction_reservedAfter"
          CHECK ("reservedQuantityAfter" IS NULL OR "reservedQuantityAfter" >= 0)
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inventoryTransaction_orderId"
      ON "inventoryTransaction" ("orderId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_inventoryTransaction_orderItemId"
      ON "inventoryTransaction" ("orderItemId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX "IDX_inventoryTransaction_orderItemId"
    `);
    await queryRunner.query(`
      DROP INDEX "IDX_inventoryTransaction_orderId"
    `);

    await queryRunner.query(`
      ALTER TABLE "inventoryTransaction"
        DROP CONSTRAINT "CHK_inventoryTransaction_reservedAfter",
        DROP CONSTRAINT "CHK_inventoryTransaction_reservedBefore",
        DROP CONSTRAINT "FK_inventoryTransaction_orderItem",
        DROP CONSTRAINT "FK_inventoryTransaction_order",
        DROP COLUMN "reservedQuantityAfter",
        DROP COLUMN "reservedQuantityBefore",
        DROP COLUMN "orderItemId",
        DROP COLUMN "orderId",
        ALTER COLUMN "adjustedBy" SET NOT NULL
    `);

    await queryRunner.query(`DROP INDEX "IDX_orderItem_variantId"`);
    await queryRunner.query(`DROP INDEX "IDX_orderItem_orderId"`);
    await queryRunner.query(`DROP TABLE "orderItem"`);

    await queryRunner.query(
      `DROP INDEX "IDX_order_status_reservationExpiresAt"`,
    );
    await queryRunner.query(`DROP INDEX "IDX_order_userId_createdAt"`);
    await queryRunner.query(`DROP INDEX "UQ_order_orderNumber"`);
    await queryRunner.query(`DROP TABLE "order"`);
  }
}
