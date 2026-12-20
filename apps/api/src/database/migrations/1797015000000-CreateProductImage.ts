import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProductImage1797015000000
  implements MigrationInterface
{
  name = 'CreateProductImage1797015000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "productImage" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "productId" uuid NOT NULL,
        "secureUrl" varchar(500) NOT NULL,
        "publicId" varchar(255) NOT NULL,
        "altText" varchar(200),
        "sortOrder" integer NOT NULL DEFAULT 0,
        "isPrimary" boolean NOT NULL DEFAULT false,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_productImage_id"
          PRIMARY KEY ("id"),

        CONSTRAINT "UQ_productImage_publicId"
          UNIQUE ("publicId"),

        CONSTRAINT "FK_productImage_productId"
          FOREIGN KEY ("productId")
          REFERENCES "product"("id")
          ON DELETE CASCADE
          ON UPDATE CASCADE,

        CONSTRAINT "CHK_productImage_sortOrder"
          CHECK ("sortOrder" >= 0)
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_productImage_productId_sortOrder"
      ON "productImage" ("productId", "sortOrder")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_productImage_one_primary_per_product"
      ON "productImage" ("productId")
      WHERE "isPrimary" = true
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "productImage"
    `);
  }
}
