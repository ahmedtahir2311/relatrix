import { isIP } from 'net';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { allowsLocalServers, env, isDev } from '../../config/env';

/** A mail server that a user connected. */
export interface MailServer {
  host: string;
  /** What to dial: the address that was checked. */
  address: string;
  port: number;
  username: string;
  password: string;
  from: string;
}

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

  /** False in development too, where an email is only printed. */
  get canSend(): boolean {
    return this.transport !== null;
  }

  /** Throws, in words for the user, unless their server takes an email to them. */
  async sendTest(to: string, server: MailServer): Promise<void> {
    try {
      await deliver(server, {
        to,
        subject: 'Relatrix can send you email',
        body: ['Your mail server is connected. If you forget your Relatrix password, the link to reset it comes from here.'],
      });
    } catch (err) {
      throw new BadRequestException(whyNot(err as Error & { code?: string }, server));
    }
  }

  /** Goes through the user's own server when they have one, and through ours if that fails. */
  async sendPasswordReset(email: string, token: string, own?: MailServer): Promise<void> {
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
    }, own);
  }

  /**
   * To a new account's address, or to the one a user wants to change to. Never
   * through the user's own server: they could read the link there without
   * owning the address.
   */
  async sendConfirmation(email: string, token: string, name: string, isNewAccount: boolean): Promise<void> {
    const url = new URL('/confirm-email', env.WEB_APP_URL);
    url.searchParams.set('token', token);
    await this.send({
      to: email,
      subject: isNewAccount ? 'Welcome to Relatrix: confirm your email' : 'Confirm your new email for Relatrix',
      body: [
        `Hi ${name},`,
        isNewAccount
          ? 'Your account is ready. To connect databases and share your work, confirm that this address is yours. Open this link within 24 hours:'
          : 'You asked to use this address for your Relatrix account. To confirm it, open this link within 24 hours:',
        'If it wasn’t you, ignore this email.',
      ],
      link: { label: 'Confirm email', url: url.href },
    });
  }

  private async send(message: Message, own?: MailServer): Promise<void> {
    const { to, subject } = message;
    if (own) {
      try {
        return await deliver(own, message);
      } catch (err) {
        this.logger.warn(`Could not send "${subject}" through the user's own server: ${(err as Error).message}`);
      }
    }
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
    else this.logger.warn(`"${subject}" was not sent: no mail server is set up`);
  }
}

async function deliver(server: MailServer, message: Message): Promise<void> {
  const transport = createTransport({
    host: server.address,
    port: server.port,
    secure: server.port === 465,
    // Never a password in the clear, except to a test server on a developer's computer
    requireTLS: !allowsLocalServers,
    auth: { user: server.username, pass: server.password },
    // The name the certificate must be for
    tls: isIP(server.host) ? {} : { servername: server.host },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    await transport.sendMail({ from: { name: 'Relatrix', address: server.from }, to: message.to, subject: message.subject, text: toText(message), html: toHtml(message) });
  } finally {
    transport.close();
  }
}

function whyNot({ code }: { code?: string }, { host, port, from }: MailServer): string {
  switch (code) {
    case 'EAUTH':
      return 'The mail server did not accept this user name and password. Some providers want an app password here.';
    case 'EENVELOPE':
      return `The mail server refused to send from ${from} to your account’s address.`;
    case 'ETLS':
      return 'The mail server offers no secure connection on this port. Try port 465 or 587.';
    case 'ECONNECTION':
    case 'ETIMEDOUT':
    case 'ESOCKET':
    case 'EDNS':
      return `Could not connect safely to ${host} on port ${port}. Check both.`;
    default:
      return 'The mail server did not take the test email, so nothing was saved.';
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
