import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { EmailSenderPort } from '../../../application/ports/email-sender.port';

@Injectable()
export class SmtpEmailAdapter implements EmailSenderPort {
  private readonly transporter: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    const production = config.get<string>('NODE_ENV') === 'production';
    const host = config.get<string>('SMTP_HOST') || (production ? '' : '127.0.0.1');
    const portValue = config.get<string>('SMTP_PORT');
    const port = Number(portValue || (production ? '587' : '1025'));
    const secureValue = config.get<string>('SMTP_SECURE');
    const secure = secureValue ? secureValue.toLowerCase() === 'true' : port === 465;
    const user = config.get<string>('SMTP_USER');
    const password = config.get<string>('SMTP_PASSWORD');
    this.from = config.get<string>('SMTP_FROM') || (production ? '' : 'JobAgent <noreply@localhost>');

    if (!host || !this.from) {
      throw new Error('SMTP_HOST and SMTP_FROM must be configured in production.');
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('SMTP_PORT must be a valid TCP port.');
    }
    if (!!user !== !!password) {
      throw new Error('SMTP_USER and SMTP_PASSWORD must be configured together.');
    }

    this.transporter = createTransport({
      host,
      port,
      secure,
      ...(user && password ? { auth: { user, pass: password } } : {}),
    });
  }

  async sendPasswordReset(email: string, resetUrl: string): Promise<void> {
    const safeUrl = resetUrl
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    await this.transporter.sendMail({
      from: this.from,
      to: email,
      subject: 'Réinitialisation de votre mot de passe JobAgent',
      text: `Pour définir un nouveau mot de passe, ouvrez ce lien (valable 15 minutes) : ${resetUrl}`,
      html: `<p>Vous avez demandé la réinitialisation de votre mot de passe JobAgent.</p><p><a href="${safeUrl}">Choisir un nouveau mot de passe</a></p><p>Ce lien est valable 15 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>`,
    });
  }
}
