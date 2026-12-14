import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserProfile1797009000000 implements MigrationInterface {
  name = 'CreateUserProfile1797009000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "userProfile" (
        "userId" uuid NOT NULL,
        "firstName" character varying(100),
        "lastName" character varying(100),
        "phoneNumber" character varying(20),
        "profileImageUrl" character varying(500),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_userProfile_userId" PRIMARY KEY ("userId"),
        CONSTRAINT "FK_userProfile_userAccount"
          FOREIGN KEY ("userId")
          REFERENCES "userAccount"("id")
          ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE "userProfile"
    `);
  }
}
