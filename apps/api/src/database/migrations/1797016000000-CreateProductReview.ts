import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProductReview1797016000000 implements MigrationInterface {
  name = 'CreateProductReview1797016000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "productReview" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "productId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "rating" smallint NOT NULL,
        "title" varchar(150) NOT NULL,
        "comment" text NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT "PK_productReview_id"
          PRIMARY KEY ("id"),

        CONSTRAINT "FK_productReview_productId"
          FOREIGN KEY ("productId")
          REFERENCES "product"("id")
          ON DELETE CASCADE
          ON UPDATE CASCADE,

        CONSTRAINT "FK_productReview_userId"
          FOREIGN KEY ("userId")
          REFERENCES "userAccount"("id")
          ON DELETE CASCADE
          ON UPDATE CASCADE,

        CONSTRAINT "CHK_productReview_rating"
          CHECK ("rating" >= 1 AND "rating" <= 5),

        CONSTRAINT "CHK_productReview_status"
          CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED')),

        CONSTRAINT "UQ_productReview_productId_userId"
          UNIQUE ("productId", "userId")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_productReview_productId_status"
      ON "productReview" ("productId", "status")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_productReview_userId"
      ON "productReview" ("userId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "productReview"
    `);
  }
}
