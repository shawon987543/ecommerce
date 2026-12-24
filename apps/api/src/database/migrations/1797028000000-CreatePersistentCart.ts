import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePersistentCart1797028000000
  implements MigrationInterface
{
  name = 'CreatePersistentCart1797028000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "cart" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_cart" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_cart_userId" UNIQUE ("userId"),
        CONSTRAINT "FK_cart_userId"
          FOREIGN KEY ("userId")
          REFERENCES "userAccount"("id")
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "cartItem" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "cartId" uuid NOT NULL,
        "variantId" uuid NOT NULL,
        "quantity" integer NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_cartItem" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_cartItem_cartId_variantId"
          UNIQUE ("cartId", "variantId"),
        CONSTRAINT "CHK_cartItem_quantity_positive"
          CHECK ("quantity" > 0),
        CONSTRAINT "FK_cartItem_cartId"
          FOREIGN KEY ("cartId")
          REFERENCES "cart"("id")
          ON DELETE CASCADE,
        CONSTRAINT "FK_cartItem_variantId"
          FOREIGN KEY ("variantId")
          REFERENCES "productVariant"("id")
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_cartItem_cartId"
      ON "cartItem" ("cartId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_cartItem_variantId"
      ON "cartItem" ("variantId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "cartItem"`);
    await queryRunner.query(`DROP TABLE "cart"`);
  }
}