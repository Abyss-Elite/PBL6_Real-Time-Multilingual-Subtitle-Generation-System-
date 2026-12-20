import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEmailVerificationAndAuthActionTokens1795000000000
  implements MigrationInterface
{
  name = "AddEmailVerificationAndAuthActionTokens1795000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "emailVerifiedAt" TIMESTAMP WITH TIME ZONE`,
    );
    // Accounts created before email verification was introduced remain usable.
    await queryRunner.query(
      `UPDATE "users" SET "emailVerifiedAt" = now() WHERE "emailVerifiedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "auth_action_tokens" ("tokenHash" character varying(64) NOT NULL, "userId" uuid NOT NULL, "purpose" character varying(30) NOT NULL, "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_auth_action_tokens_token_hash" PRIMARY KEY ("tokenHash"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_auth_action_tokens_user_purpose" ON "auth_action_tokens" ("userId", "purpose")`,
    );
    await queryRunner.query(
      `ALTER TABLE "auth_action_tokens" ADD CONSTRAINT "FK_auth_action_tokens_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "auth_action_tokens" DROP CONSTRAINT "FK_auth_action_tokens_user"`,
    );
    await queryRunner.query(
      `DROP INDEX "IDX_auth_action_tokens_user_purpose"`,
    );
    await queryRunner.query(`DROP TABLE "auth_action_tokens"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "emailVerifiedAt"`);
  }
}
