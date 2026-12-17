export interface EmailSenderPort {
  sendPasswordReset(email: string, resetUrl: string): Promise<void>;
}
