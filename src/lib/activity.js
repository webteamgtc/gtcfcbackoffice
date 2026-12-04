import 'server-only';
import { headers } from 'next/headers';
import { query, queryOne } from '@/lib/db';

/**
 * The back office's activity log (table admin_activity, page /dashboard-admin/activity): every sign-in, change and
 * sensitive look-up, with who (e-mail and name at the time), when, on which record and the before / after in `details`.
 * Never holds a revealed value or a password. Writing it never breaks the action it records: a failure is logged only.
 */
export const ACTIONS = {
  login: 'Signed in',
  login_failed: 'Failed sign-in',
  logout: 'Signed out',
  reveal: 'Viewed protected data',
  export: 'Exported CSV',
  risk_review_approved: 'Approved compliance review',
  max_open: 'Opened MAX account',
  risk_updated: 'Changed client risk data',
  risk_override: 'Overrode risk rating',
  risk_recalculated: 'Recalculated risk',
  matrix_saved: 'Changed risk matrix',
  admin_created: 'Created admin user',
  admin_updated: 'Changed admin user',
  admin_password_reset: 'Reset admin password',
  password_changed: 'Changed own password'
};

async function requestIp() {
  try {
    const h = await headers();
    return (h.get('x-forwarded-for') ?? h.get('x-real-ip') ?? '').split(',')[0].trim().slice(0, 45) || null;
  } catch {
    return null;
  }
}

/** admin = { email, name } (or an e-mail); entry = { action, targetType, targetId, summary, details } */
export async function logActivity(admin, { action, targetType = null, targetId = null, summary, details = null }) {
  const email = typeof admin === 'string' ? admin : admin?.email;
  const name = typeof admin === 'string' ? null : (admin?.name ?? null);
  console.info(`[admin-audit] ${email}: ${summary}`);
  try {
    await query('INSERT INTO admin_activity (admin_email, admin_name, action, target_type, target_id, summary, details, ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
      String(email ?? 'unknown').slice(0, 254),
      name ? String(name).slice(0, 100) : null,
      action,
      targetType,
      targetId == null ? null : String(targetId),
      String(summary).slice(0, 500),
      details ? JSON.stringify(details) : null,
      await requestIp()
    ]);
  } catch (err) {
    console.error('[activity] could not record:', err.message);
  }
}

export const ACTIVITY_PAGE_SIZE = 50;
const like = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** One page of the log, newest first. filter = { admin, action, target ('application:12'), q, from, to (YYYY-MM-DD) } */
export async function listActivity(filter = {}, page = 1) {
  const where = [];
  const params = [];
  if (filter.admin) {
    where.push('admin_email = ?');
    params.push(String(filter.admin).toLowerCase());
  }
  if (filter.action && ACTIONS[filter.action]) {
    where.push('action = ?');
    params.push(filter.action);
  }
  const t = /^([a-z_]+):(\S+)$/.exec(String(filter.target ?? ''));
  if (t) {
    where.push('target_type = ? AND target_id = ?');
    params.push(t[1], t[2]);
  }
  const q = String(filter.q ?? '').trim().slice(0, 80);
  if (q) {
    where.push('(summary LIKE ? OR admin_email LIKE ? OR admin_name LIKE ? OR target_id = ?)');
    params.push(like(q), like(q), like(q), q);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(filter.from ?? '')) {
    where.push('created_at >= ?');
    params.push(`${filter.from} 00:00:00`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(filter.to ?? '')) {
    where.push('created_at < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(`${filter.to} 00:00:00`);
  }
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const total = Number((await queryOne(`SELECT COUNT(*) AS n FROM admin_activity ${sql}`, params)).n);
  const pages = Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE));
  page = Math.min(Math.max(1, Math.floor(Number(page)) || 1), pages);
  const rows = await query(
    `SELECT id, admin_email AS adminEmail, admin_name AS adminName, action, target_type AS targetType, target_id AS targetId, summary, details, ip, created_at AS createdAt
       FROM admin_activity ${sql} ORDER BY id DESC LIMIT ${ACTIVITY_PAGE_SIZE} OFFSET ${(page - 1) * ACTIVITY_PAGE_SIZE}`,
    params
  );
  return { rows: rows.map((r) => ({ ...r, details: typeof r.details === 'string' ? JSON.parse(r.details) : r.details })), total, page, pages };
}

/** The people who appear in the log (for the filter). */
export const activityAdmins = () => query('SELECT admin_email AS email, MAX(admin_name) AS name FROM admin_activity GROUP BY admin_email ORDER BY admin_email').catch(() => []);

/** The latest entries about one record (application page). */
export const activityFor = (targetType, targetId, limit = 15) =>
  query(
    `SELECT id, admin_email AS adminEmail, admin_name AS adminName, action, summary, created_at AS createdAt FROM admin_activity WHERE target_type = ? AND target_id = ? ORDER BY id DESC LIMIT ${Number(limit) | 0}`,
    [targetType, String(targetId)]
  ).catch(() => []);
