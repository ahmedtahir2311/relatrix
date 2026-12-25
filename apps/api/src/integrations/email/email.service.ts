import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { env, isDev } from '../../config/env';

interface Message {
  to: string;
  subject: string;
  /** Paragraphs of plain text. */
  body: string[];
  link?: { label: string; url: string };
}

/**
 * Sends email over SMTP. Sending never throws: a mail server that is down
 * must not fail the sign-up or password reset that asked for it, and the
 * answer to a password reset must not differ for emails that exist.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly transport: Transporter | null = env.SMTP_URL ? createTransport(env.SMTP_URL) : null;

  async sendPasswordReset(email: string, token: string): Promise<void> {
    const url = new URL('/reset-password', env.WEB_APP_URL);
    url.searchParams.set('token', token);
    await this.send({
      to: email,
      subject: 'Reset your Relatrix password',
      body: [
        'Someone asked to reset the password of your Relatrix account. To choose a new one, open this link within 60 minutes:',
        'If it wasn’t you, ignore this email. Your password stays the same.',
      ],
      link: { label: 'Reset password', url: url.href },
    });
  }

  async sendWelcome(email: string, name: string): Promise<void> {
    await this.send({
      to: email,
      subject: 'Welcome to Relatrix',
      body: [`Hi ${name},`, 'Your account is ready. Design your first schema, then fill it with test data.'],
      link: { label: 'Open Relatrix', url: new URL('/dashboard', env.WEB_APP_URL).href },
    });
  }

  private async send(message: Message): Promise<void> {
    const { to, subject } = message;
    if (this.transport) {
      try {
        await this.transport.sendMail({ from: env.EMAIL_FROM, to, subject, text: toText(message), html: toHtml(message) });
      } catch (err) {
        this.logger.error(`Could not send "${subject}": ${(err as Error).message}`);
      }
      return;
    }

    if (isDev) this.logger.log(`Email to ${to} (not sent, SMTP_URL is not set)\n${subject}\n\n${toText(message)}`);
    // The link can hold a reset token, so it stays out of any other log
    else this.logger.warn(`"${subject}" was not sent: SMTP_URL is not set`);
  }
}

/** The link comes after the first paragraph that leads up to it, or last. */
function layout<T>({ body, link }: Message, text: (t: string) => T, anchor: (l: { label: string; url: string }) => T): T[] {
  const parts = body.map(text);
  if (link) {
    const after = body.findIndex((p) => p.endsWith(':'));
    parts.splice(after === -1 ? parts.length : after + 1, 0, anchor(link));
  }
  return parts;
}

function toText(message: Message): string {
  return layout(message, (p) => p, (l) => l.url).join('\n\n');
}

function toHtml(message: Message): string {
  return layout(
    message,
    (p) => `<p>${escapeHtml(p)}</p>`,
    (l) => `<p><a href="${escapeHtml(l.url)}">${escapeHtml(l.label)}</a></p>`,
  ).join('\n');
}

function escapeHtml(text: string): string {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return text.replace(/[&<>"']/g, (c) => entities[c]);
}
