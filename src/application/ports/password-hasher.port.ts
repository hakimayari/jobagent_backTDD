export interface PasswordHasherPort {
  compare(plainText: string, passwordHash: string): Promise<boolean>;
}
