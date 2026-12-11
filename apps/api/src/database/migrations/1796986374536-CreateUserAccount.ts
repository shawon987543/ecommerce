import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUserAccount1796986374536 implements MigrationInterface {
  name = 'CreateUserAccount1796986374536';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "userAccount" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "email" character varying(255) NOT NULL, "passwordHash" character varying(255) NOT NULL, "role" character varying(30) NOT NULL, "status" character varying(30) NOT NULL, "emailVerifiedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_1e7b1835cdac5a460dabc29d054" UNIQUE ("email"), CONSTRAINT "PK_cec04994cfc0e7e5d7a5886e44f" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "userAccount"`);
  }
}
