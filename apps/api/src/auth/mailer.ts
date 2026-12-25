/**
 * Sends an email to a parent. A port: the real service is chosen by the founder (docs/briefs/parent-accounts.md).
 * An email never contains anything about a child.
 */
import { Logger } from "@nestjs/common";

export interface Mailer {
  send(mail: { to: string; subject: string; text: string }): Promise<void>;
}

/** Development only: prints the email in the API's log. Never in production, where a reset link in a log is a leak. */
export class LogMailer implements Mailer {
  private readonly log = new Logger("Email (development, not sent)");
  async send(mail: { to: string; subject: string; text: string }) {
    this.log.log(`To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
  }
}
