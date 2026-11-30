import 'server-only';
import { BRAND } from '@/lib/brand';
import { VERIFY_ACTIONS } from '@/lib/verificationConfig';

// what the client does in the verification step, in the middle of a sentence
const verifyActions = VERIFY_ACTIONS.charAt(0).toLowerCase() + VERIFY_ACTIONS.slice(1);

/**
 * Outgoing e-mail through Mailgun (client and sender in src/config/nodemailer.js; same as POST /api/otp-smtp).
 * Needs MAILGUN_API_KEY in .env.
 */
export const mailConfigured = () => Boolean(process.env.MAILGUN_API_KEY);

export async function sendMail({ to, subject, text, html }) {
  if (!mailConfigured()) throw new Error('MAILGUN_API_KEY is not set');
  // loaded here: the Mailgun client throws on import when MAILGUN_API_KEY is missing
  const { MAILGUN_DOMAIN, MAILGUN_FROM, mailgunClient } = await import('@/config/nodemailer');
  await mailgunClient.messages.create(MAILGUN_DOMAIN, { from: MAILGUN_FROM, to, subject, text, html });
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// one simple branded layout for every message
function layout(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Arial,Helvetica,sans-serif;color:#141a2e">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden">
<tr><td style="background:#0b1440;padding:22px 28px;color:#e3c398;font-weight:bold;font-size:16px">${esc(BRAND.name)}</td></tr>
<tr><td style="padding:28px;font-size:15px;line-height:1.6"><h1 style="margin:0 0 14px;font-size:20px">${esc(title)}</h1>${bodyHtml}</td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #e6e9f1;font-size:12px;color:#646b82">© ${new Date().getFullYear()} ${esc(BRAND.legalName)}</td></tr>
</table></td></tr></table></body></html>`;
}

export function applicationReceivedEmail({ name, reference }) {
  return {
    subject: `We've received your application | ${BRAND.name}`,
    text: `Hello ${name},\n\nThank you. We've received your application (reference ${reference}).\n\nIf you haven't yet, please complete the identity verification on our website: ${verifyActions} Our team will then review your application and contact you about the next steps.\n\n${BRAND.name}`,
    html: layout(
      'Application received',
      `<p>Hello ${esc(name)},</p><p>Thank you. We've received your application.</p>
<p style="margin:18px 0;padding:12px 16px;background:#f6eee4;border-radius:10px">Reference: <strong>${esc(reference)}</strong></p>
<p>If you haven't yet, please complete the identity verification on our website: ${verifyActions}</p>
<p>Our team will then review your application and contact you about the next steps.</p>`
    )
  };
}

// sent once the account exists in MAX (src/lib/accountOpening.js); the only place the generated password is shown
export function accountOpenedEmail({ name, email, password, reference }) {
  const login = process.env.CAT5_LOGIN_URL;
  return {
    subject: `Your account is ready | ${BRAND.name}`,
    text: `Hello ${name},\n\nYour identity has been verified and your account is ready (reference ${reference}).\n\nYour login details:\nE-mail: ${email}\nPassword: ${password}\n${login ? `\nSign in: ${login}\n` : ''}\nPlease change this password after you first sign in, and never share it with anyone.\n\n${BRAND.name}`,
    html: layout(
      'Your account is ready',
      `<p>Hello ${esc(name)},</p><p>Your identity has been verified and your account is ready.</p>
<p style="margin:18px 0;padding:14px 16px;background:#f6eee4;border-radius:10px;line-height:1.8">E-mail: <strong>${esc(email)}</strong><br>Password: <strong style="font-family:Consolas,monospace">${esc(password)}</strong><br>Reference: ${esc(reference)}</p>
${login ? `<p><a href="${esc(login)}" style="display:inline-block;padding:12px 22px;background:#293b93;color:#fff;border-radius:10px;text-decoration:none;font-weight:bold">Sign in</a></p>` : ''}
<p>Please change this password after you first sign in, and never share it with anyone.</p>`
    )
  };
}
