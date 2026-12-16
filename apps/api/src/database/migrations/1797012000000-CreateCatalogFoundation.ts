import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCatalogFoundation1797012000000 implements MigrationInterface {
  name = 'CreateCatalogFoundation1797012000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "category" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "slug" varchar(160) NOT NULL,
        "description" text,
        "parentId" uuid,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_category_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_category_slug" UNIQUE ("slug"),
        CONSTRAINT "FK_category_parentId"
          FOREIGN KEY ("parentId")
          REFERENCES "category"("id")
          ON DELETE RESTRICT
          ON UPDATE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_category_parentId"
      ON "category" ("parentId")
    `);

    await queryRunner.query(`
      CREATE TABLE "brand" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "name" varchar(120) NOT NULL,
        "slug" varchar(160) NOT NULL,
        "description" text,
        "logoUrl" varchar(500),
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_brand_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_brand_slug" UNIQUE ("slug")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "brand"`);
    await queryRunner.query(`DROP TABLE "category"`);
  }
}
