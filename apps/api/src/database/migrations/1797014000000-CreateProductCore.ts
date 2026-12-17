import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProductCore1797014000000 implements MigrationInterface {
  name = 'CreateProductCore1797014000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "product" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "sku" varchar(100) NOT NULL,
        "name" varchar(180) NOT NULL,
        "slug" varchar(200) NOT NULL,
        "description" text,
        "categoryId" uuid NOT NULL,
        "brandId" uuid,
        "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
        "isFeatured" boolean NOT NULL DEFAULT false,
        "deletedAt" timestamptz,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_product_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_product_sku" UNIQUE ("sku"),
        CONSTRAINT "UQ_product_slug" UNIQUE ("slug"),
        CONSTRAINT "CHK_product_status"
          CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),

        CONSTRAINT "FK_product_categoryId"
          FOREIGN KEY ("categoryId")
          REFERENCES "category"("id")
          ON DELETE RESTRICT
          ON UPDATE CASCADE,

        CONSTRAINT "FK_product_brandId"
          FOREIGN KEY ("brandId")
          REFERENCES "brand"("id")
          ON DELETE SET NULL
          ON UPDATE CASCADE,

        CONSTRAINT "UQ_product_id_id" UNIQUE ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_product_categoryId"
      ON "product" ("categoryId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_product_brandId"
      ON "product" ("brandId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_product_status"
      ON "product" ("status")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_product_deletedAt"
      ON "product" ("deletedAt")
    `);

    await queryRunner.query(`
      CREATE TABLE "productVariant" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "productId" uuid NOT NULL,
        "name" varchar(100) NOT NULL,
        "sku" varchar(100) NOT NULL,
        "combinationHash" varchar(64) NOT NULL,
        "regularPrice" numeric(12,2) NOT NULL,
        "discountPrice" numeric(12,2),
        "isDefault" boolean NOT NULL DEFAULT false,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_productVariant_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_productVariant_sku" UNIQUE ("sku"),
        CONSTRAINT "UQ_productVariant_id_productId"
          UNIQUE ("id", "productId"),
        CONSTRAINT "UQ_productVariant_productId_combinationHash"
          UNIQUE ("productId", "combinationHash"),

        CONSTRAINT "CHK_productVariant_regularPrice_positive"
          CHECK ("regularPrice" > 0),

        CONSTRAINT "CHK_productVariant_discountPrice_valid"
          CHECK (
            "discountPrice" IS NULL OR
            ("discountPrice" > 0 AND "discountPrice" < "regularPrice")
          ),

        CONSTRAINT "FK_productVariant_productId"
          FOREIGN KEY ("productId")
          REFERENCES "product"("id")
          ON DELETE CASCADE
          ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_productVariant_productId"
      ON "productVariant" ("productId")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_productVariant_one_default_per_product"
      ON "productVariant" ("productId")
      WHERE "isDefault" = true
    `);

    await queryRunner.query(`
      CREATE TABLE "productOption" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "productId" uuid NOT NULL,
        "name" varchar(100) NOT NULL,
        "slug" varchar(100) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_productOption_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_productOption_productId_slug"
          UNIQUE ("productId", "slug"),
        CONSTRAINT "UQ_productOption_id_productId"
          UNIQUE ("id", "productId"),

        CONSTRAINT "FK_productOption_productId"
          FOREIGN KEY ("productId")
          REFERENCES "product"("id")
          ON DELETE CASCADE
          ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "productOptionValue" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "optionId" uuid NOT NULL,
        "value" varchar(100) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_productOptionValue_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_productOptionValue_optionId_value"
          UNIQUE ("optionId", "value"),
        CONSTRAINT "UQ_productOptionValue_id_optionId"
          UNIQUE ("id", "optionId"),

        CONSTRAINT "FK_productOptionValue_optionId"
          FOREIGN KEY ("optionId")
          REFERENCES "productOption"("id")
          ON DELETE CASCADE
          ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "productSpecification" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "productId" uuid NOT NULL,
        "name" varchar(150) NOT NULL,
        "value" text NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_productSpecification_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_productSpecification_productId_name"
          UNIQUE ("productId", "name"),

        CONSTRAINT "FK_productSpecification_productId"
          FOREIGN KEY ("productId")
          REFERENCES "product"("id")
          ON DELETE CASCADE
          ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "productVariantOption" (
        "variantId" uuid NOT NULL,
        "optionId" uuid NOT NULL,
        "productId" uuid NOT NULL,
        "optionValueId" uuid NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_productVariantOption"
          PRIMARY KEY ("variantId", "optionId"),

        CONSTRAINT "FK_productVariantOption_variant_product"
          FOREIGN KEY ("variantId", "productId")
          REFERENCES "productVariant"("id", "productId")
          ON DELETE CASCADE
          ON UPDATE CASCADE,

        CONSTRAINT "FK_productVariantOption_option_product"
          FOREIGN KEY ("optionId", "productId")
          REFERENCES "productOption"("id", "productId")
          ON DELETE CASCADE
          ON UPDATE CASCADE,

        CONSTRAINT "FK_productVariantOption_value_option"
          FOREIGN KEY ("optionValueId", "optionId")
          REFERENCES "productOptionValue"("id", "optionId")
          ON DELETE CASCADE
          ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_productVariantOption_productId"
      ON "productVariantOption" ("productId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "productVariantOption"`);
    await queryRunner.query(`DROP TABLE "productSpecification"`);
    await queryRunner.query(`DROP TABLE "productOptionValue"`);
    await queryRunner.query(`DROP TABLE "productOption"`);
    await queryRunner.query(`DROP TABLE "productVariant"`);
    await queryRunner.query(`DROP TABLE "product"`);
  }
}
