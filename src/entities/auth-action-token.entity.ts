import { Column, Entity, Index, PrimaryColumn } from "typeorm";

export type AuthActionTokenPurpose = "verify_email" | "reset_password";

@Entity("auth_action_tokens")
@Index("IDX_auth_action_tokens_user_purpose", ["userId", "purpose"])
export class AuthActionToken {
  @PrimaryColumn({ type: "varchar", length: 64 })
  tokenHash!: string;

  @Column({ type: "uuid" })
  userId!: string;

  @Column({ type: "varchar", length: 30 })
  purpose!: AuthActionTokenPurpose;

  @Column({ type: "timestamptz" })
  expiresAt!: Date;
}
