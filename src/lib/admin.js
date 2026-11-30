import 'server-only';
import { cache } from 'react';
import { createHmac } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ADMIN_HOME, ADMIN_LOGIN } from '@/lib/adminRoutes';
import { query, queryOne } from '@/lib/db';

/**
 * Administrator access for the back office (src/app/dashboard-admin). Separate from the client session:
 *   · its own cookie ("admin_session", 8 hours) signed with a key derived from SESSION_SECRET, so a client session can
 *     never open the admin pages and the other way round;
 *   · two kinds of accounts:
 *       – admin_users (database), managed on the back office's "Admin users" page by a super admin: name, e-mail,
 *         password (bcrypt), role, active;
 *       – ADMIN_USERS in .env, the bootstrap accounts, always super admins and not editable from the back office:
 *           ADMIN_USERS=anna@gtcfx.com:<base64 bcrypt hash>,omar@gtcfx.com:<base64 bcrypt hash>
 *         Make an entry with:  node scripts/admin-hash.mjs anna@gtcfx.com 'her password'
 *   · every page re-checks the cookie AND the account: a disabled account, a new password (password_changed_at) or an
 *     e-mail taken out of ADMIN_USERS signs that person out straight away.
 */
const COOKIE = 'admin_session';
const TTL_SECONDS = 8 * 60 * 60;

/** Roles and what they may do. */
export const ROLES = {
  super_admin: { label: 'Super admin', can: ['view', 'export', 'sensitive', 'review', 'max', 'risk_edit', 'matrix', 'activity', 'admins'] },
  compliance: { label: 'Compliance', can: ['view', 'export', 'sensitive', 'review', 'max', 'risk_edit', 'matrix', 'activity'] },
  support: { label: 'Support (read only)', can: ['view'] }
};
export const ROLE_KEYS = Object.keys(ROLES);
export const can = (user, permission) => Boolean(user && ROLES[user.role]?.can.includes(permission));

export const PASSWORD_MIN = 10;
/** A password rule the pages show and check: 10+ characters with a letter and a digit. */
export function passwordProblem(pw) {
  pw = String(pw ?? '');
  if (pw.length < PASSWORD_MIN) return `The password must have at least ${PASSWORD_MIN} characters.`;
  if (pw.length > 72) return 'The password can have at most 72 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'The password must contain letters and digits.';
  return null;
}
export const hashPassword = (pw) => bcrypt.hash(String(pw), 12);

function signingKey() {
  if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
  return createHmac('sha256', process.env.SESSION_SECRET).update('admin-session-v1').digest();
}

/** { 'anna@gtcfx.com': '$2b$…' } from ADMIN_USERS. */
function envAdmins() {
  const out = {};
  for (const entry of String(process.env.ADMIN_USERS ?? '').split(',')) {
    const i = entry.indexOf(':');
    if (i < 1) continue;
    const email = entry.slice(0, i).trim().toLowerCase();
    const hash = Buffer.from(entry.slice(i + 1).trim(), 'base64').toString('utf8');
    if (email && /^\$2[aby]\$/.test(hash)) out[email] = hash;
  }
  return out;
}
export const isEnvAdmin = (email) => Boolean(envAdmins()[String(email ?? '').toLowerCase()]);

const nameFromEmail = (email) =>
  String(email ?? '')
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join(' ');

/** A database account by e-mail, or null (also when the table does not exist yet). */
async function dbAdmin(email) {
  try {
    return await queryOne('SELECT id, email, name, password_hash, role, active, password_changed_at FROM admin_users WHERE email = ?', [email]);
  } catch (err) {
    if (err.code !== 'ER_NO_SUCH_TABLE') console.error('[admin] admin_users:', err.message);
    return null;
  }
}
const stamp = (row) => (row?.password_changed_at ? new Date(row.password_changed_at).getTime() : 0);

export async function adminConfigured() {
  if (Object.keys(envAdmins()).length) return true;
  try {
    return Boolean(await queryOne('SELECT 1 AS ok FROM admin_users WHERE active = 1 LIMIT 1'));
  } catch {
    return false;
  }
}

// a hash to compare against when the e-mail is unknown, so a wrong e-mail takes as long as a wrong password
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// best effort, in this server's memory: 5 wrong tries per e-mail+address, then 15 minutes of waiting
const tries = (globalThis._adminTries ??= new Map());
const WINDOW = 15 * 60 * 1000;
const MAX_TRIES = 5;
const tooMany = (k) => {
  const t = tries.get(k);
  if (!t || Date.now() - t.at > WINDOW) return false;
  return t.n >= MAX_TRIES;
};
const fail = (k) => {
  const t = tries.get(k);
  tries.set(k, !t || Date.now() - t.at > WINDOW ? { n: 1, at: Date.now() } : { n: t.n + 1, at: t.at });
};

/** → { ok: true, email, stamp } | { ok: false, reason: 'locked' | 'invalid' | 'disabled' | 'not_configured' } */
export async function checkAdminLogin(email, password, ip = '') {
  if (!(await adminConfigured())) return { ok: false, reason: 'not_configured' };
  email = String(email ?? '').trim().toLowerCase();
  const key = `${email}|${ip}`;
  if (tooMany(key)) return { ok: false, reason: 'locked' };
  const envHash = envAdmins()[email];
  const row = envHash ? null : await dbAdmin(email);
  const hash = envHash ?? row?.password_hash ?? DUMMY_HASH;
  const match = await bcrypt.compare(String(password ?? ''), hash);
  if (!match || (!envHash && !row)) {
    fail(key);
    return { ok: false, reason: 'invalid' };
  }
  if (row && !row.active) return { ok: false, reason: 'disabled' };
  tries.delete(key);
  if (row) await query('UPDATE admin_users SET last_login_at = NOW() WHERE id = ?', [row.id]).catch(() => {});
  return { ok: true, email, stamp: envHash ? 0 : stamp(row) };
}

export async function createAdminSession(email, pwStamp = 0) {
  const token = await new SignJWT({ admin: email, pv: pwStamp })
    .setProtectedHeader({ alg: 'HS256' })
    .setAudience('admin')
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(signingKey());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: TTL_SECONDS,
    path: '/' // the sign-in page (/dashboard/…) and the dashboard (/dashboard-admin/…) are different paths
  });
}

export async function deleteAdminSession() {
  (await cookies()).delete({ name: COOKIE, path: '/' });
}

/**
 * The signed-in administrator → { email, name, role, roleLabel, source: 'env' | 'db', id } or null.
 * Once per request (React cache), so the layout, the page and its frame share one lookup.
 */
export const getAdminUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let payload;
  try {
    ({ payload } = await jwtVerify(token, signingKey(), { algorithms: ['HS256'], audience: 'admin' }));
  } catch {
    return null;
  }
  const email = String(payload.admin ?? '').toLowerCase();
  if (envAdmins()[email]) return { email, name: nameFromEmail(email), role: 'super_admin', roleLabel: ROLES.super_admin.label, source: 'env', id: null };
  const row = await dbAdmin(email);
  if (!row || !row.active || !ROLES[row.role] || Number(payload.pv ?? 0) !== stamp(row)) return null; // disabled, new password → out
  return { email, name: row.name || nameFromEmail(email), role: row.role, roleLabel: ROLES[row.role].label, source: 'db', id: row.id };
});

/** The signed-in administrator's e-mail, or null. */
export async function getAdmin() {
  return (await getAdminUser())?.email ?? null;
}

/** For admin pages: the administrator's e-mail, or sends the visitor to the sign-in page. */
export async function requireAdmin() {
  const user = await getAdminUser();
  if (!user) redirect(ADMIN_LOGIN);
  return user.email;
}

/** For admin pages that need a permission: the administrator (object), or the sign-in / home page. */
export async function requireAdminUser(permission) {
  const user = await getAdminUser();
  if (!user) redirect(ADMIN_LOGIN);
  if (permission && !can(user, permission)) redirect(`${ADMIN_HOME}?denied=1`);
  return user;
}
