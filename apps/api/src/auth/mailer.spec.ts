import { loginCodeEmail, maskEmail, SmtpMailer, type MailTransport } from './mailer.js';

describe('SmtpMailer', () => {
  it('emails the code to the student from the configured address', async () => {
    const sent: Parameters<MailTransport['sendMail']>[0][] = [];
    const mailer = new SmtpMailer({ sendMail: async (m) => sent.push(m) }, 'ClearTech <team@gmail.com>');

    await mailer.sendLoginCode('student@mun.ca', '482913', 10);

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('student@mun.ca');
    expect(sent[0].from).toBe('ClearTech <team@gmail.com>');
    expect(sent[0].subject).toContain('482913');
    expect(sent[0].text).toContain('expires in 10 minutes');
  });

  it('passes a sending failure up so the login page can show the try-again message', async () => {
    const mailer = new SmtpMailer(
      { sendMail: async () => Promise.reject(new Error('smtp down')) },
      'team@gmail.com',
    );
    await expect(mailer.sendLoginCode('student@mun.ca', '111111', 10)).rejects.toThrow('smtp down');
  });
});

describe('login code email text', () => {
  it('has the code and no other personal data', () => {
    const m = loginCodeEmail('123456', 10);
    expect(m.subject).toBe('Your ClearTech login code: 123456');
    expect(m.text).not.toMatch(/@/);
  });

  it('masks the email in the terminal line', () => {
    expect(maskEmail('kritis@mun.ca')).toBe('kr****@mun.ca');
  });
});
