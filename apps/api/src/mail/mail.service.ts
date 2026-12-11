import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
    const smtpPort = Number(this.configService.getOrThrow<string>('SMTP_PORT'));

    if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
      throw new Error('SMTP_PORT must be a valid port number.');
    }

    this.transporter = nodemailer.createTransport({
      host: this.configService.getOrThrow<string>('SMTP_HOST'),
      port: smtpPort,
      secure: this.configService.getOrThrow<string>('SMTP_SECURE') === 'true',
      auth: {
        user: this.configService.getOrThrow<string>('SMTP_USER'),
        pass: this.configService.getOrThrow<string>('SMTP_PASS'),
      },
    });
  }

  async sendVerificationEmail(
    recipient: string,
    verificationUrl: string,
  ): Promise<void> {
    const sender = this.configService.getOrThrow<string>('SMTP_FROM');

    await this.transporter.sendMail({
      from: sender,
      to: recipient,
      subject: 'Verify your Voltique account',
      text: `Verify your Voltique account by opening this link: ${verificationUrl}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
          <h2>Welcome to Voltique!</h2>
          <p>Thank you for creating an account.</p>
          <p>Please verify your email address using the button below:</p>
          <a
            href="${verificationUrl}"
            style="
              display: inline-block;
              padding: 12px 20px;
              background-color: #111827;
              color: #ffffff;
              text-decoration: none;
              border-radius: 6px;
            "
          >
            Verify Email
          </a>
          <p>If you did not create this account, you can ignore this email.</p>
        </div>
      `,
    });
  }

  async sendPasswordResetEmail(
    recipient: string,
    resetUrl: string,
  ): Promise<void> {
    const sender = this.configService.getOrThrow<string>('SMTP_FROM');

    await this.transporter.sendMail({
      from: sender,
      to: recipient,
      subject: 'Reset your Voltique password',
      text: `Reset your Voltique password using this link: ${resetUrl}. This link expires in 15 minutes. If you did not request a password reset, ignore this email.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto;">
          <h2>Reset your Voltique password</h2>
          <p>We received a request to reset your password.</p>
          <p>Click the button below to choose a new password:</p>
          <a
            href="${resetUrl}"
            style="
              display: inline-block;
              padding: 12px 20px;
              background-color: #111827;
              color: #ffffff;
              text-decoration: none;
              border-radius: 6px;
            "
          >
            Reset Password
          </a>
          <p>This link expires in 15 minutes.</p>
          <p>If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });
  }
}
