'use server';

import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { can, createAdminSession, getAdminUser, hashPassword, isEnvAdmin, passwordProblem, ROLES } from '@/lib/admin';
import { logActivity } from '@/lib/activity';
import { ADMIN_HOME } from '@/lib/adminRoutes';
import { isDuplicate, query, queryOne } from '@/lib/db';

/**
 * Back-office accounts (table admin_users), for super admins: create, change name / role / active, reset the password.
 * Accounts in ADMIN_USERS (.env) are not touched here. Nobody can disable or demote themselves, so there is always
 * someone left to manage the accounts. Every change goes to the activity log (never a password).
 */
const PAGE = `${ADMIN_HOME}/admins`;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function superAdmin() {
  const user = await getAdminUser();
  if (!user) return { error: 'Please sign in again.' };
  if (!can(user, 'admins')) return { error: 'Only a super admin can manage admin users.' };
  return { user };
}

export async function createAdminUser(state, formData) {
  const { user, error } = await superAdmin();
  if (error) return { error };
  const name = String(formData.get('name') ?? '').trim().slice(0, 100);
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const role = String(formData.get('role') ?? '');
  const password = String(formData.get('password') ?? '');
  const values = { name, email, role };
  if (name.length < 2) return { error: 'Please enter the name.', values };
  if (!EMAIL.test(email) || email.length > 254) return { error: 'Please enter a valid e-mail address.', values };
  if (!ROLES[role]) return { error: 'Please choose a role.', values };
  const weak = passwordProblem(password);
  if (weak) return { error: weak, values };
  if (isEnvAdmin(email)) return { error: 'This e-mail is already a super admin in ADMIN_USERS (.env).', values };
  try {
    const res = await query('INSERT INTO admin_users (email, name, password_hash, role, created_by) VALUES (?, ?, ?, ?, ?)', [email, name, await hashPassword(password), role, user.email]);
    await logActivity(user, { action: 'admin_created', targetType: 'admin', targetId: res.insertId, summary: `Created admin user ${name} <${email}> as ${ROLES[role].label}`, details: { email, name, role } });
    revalidatePath(PAGE);
    return { ok: true, message: `${name} can now sign in with ${email}.` };
  } catch (err) {
    if (isDuplicate(err)) return { error: 'There is already an admin user with this e-mail.', values };
    console.error('[admin] create admin user:', err.message);
    return { error: 'Could not create the account. Has the database been migrated (npm run db:migrate)?', values };
  }
}

/** Changes name, role and / or active of one account. changes = { name?, role?, active? } */
export async function updateAdminUser(id, changes) {
  const { user, error } = await superAdmin();
  if (error) return { error };
  if (!/^\d+$/.test(String(id))) return { error: 'Not available.' };
  const row = await queryOne('SELECT id, email, name, role, active FROM admin_users WHERE id = ?', [id]);
  if (!row) return { error: 'Account not found.' };
  const self = row.email === user.email;
  const set = {};
  const diff = [];
  if (changes.name !== undefined) {
    const name = String(changes.name).trim().slice(0, 100);
    if (name.length < 2) return { error: 'Please enter the name.' };
    if (name !== row.name) {
      set.name = name;
      diff.push({ field: 'Name', from: row.name, to: name });
    }
  }
  if (changes.role !== undefined && changes.role !== row.role) {
    if (!ROLES[changes.role]) return { error: 'Unknown role.' };
    if (self) return { error: "You can't change your own role." };
    set.role = changes.role;
    diff.push({ field: 'Role', from: ROLES[row.role]?.label ?? row.role, to: ROLES[changes.role].label });
  }
  if (changes.active !== undefined && Boolean(changes.active) !== Boolean(row.active)) {
    if (self) return { error: "You can't disable your own account." };
    set.active = changes.active ? 1 : 0;
    diff.push({ field: 'Status', from: row.active ? 'Active' : 'Disabled', to: changes.active ? 'Active' : 'Disabled' });
  }
  if (!diff.length) return { ok: true };
  // a disabled account or a new role signs the person out (their session carries the password stamp)
  const cols = Object.keys(set);
  const bump = set.active === 0 || set.role ? ', password_changed_at = CURRENT_TIMESTAMP(3)' : '';
  await query(`UPDATE admin_users SET ${cols.map((c) => `${c} = ?`).join(', ')}${bump} WHERE id = ?`, [...cols.map((c) => set[c]), id]);
  await logActivity(user, {
    action: 'admin_updated',
    targetType: 'admin',
    targetId: id,
    summary: `Changed admin user ${row.name} <${row.email}>: ${diff.map((d) => `${d.field} ${d.from} → ${d.to}`).join(', ')}`,
    details: { email: row.email, changes: diff }
  });
  revalidatePath(PAGE);
  return { ok: true };
}

/** Sets a new password for another account (signs them out everywhere). */
export async function resetAdminPassword(id, password) {
  const { user, error } = await superAdmin();
  if (error) return { error };
  if (!/^\d+$/.test(String(id))) return { error: 'Not available.' };
  const weak = passwordProblem(password);
  if (weak) return { error: weak };
  const row = await queryOne('SELECT id, email, name FROM admin_users WHERE id = ?', [id]);
  if (!row) return { error: 'Account not found.' };
  await query('UPDATE admin_users SET password_hash = ?, password_changed_at = CURRENT_TIMESTAMP(3) WHERE id = ?', [await hashPassword(password), id]);
  await logActivity(user, { action: 'admin_password_reset', targetType: 'admin', targetId: id, summary: `Reset the password of ${row.name} <${row.email}>` });
  revalidatePath(PAGE);
  return { ok: true };
}

/** The signed-in person changes their own password (database accounts only). Keeps them signed in on this browser. */
export async function changeOwnPassword(state, formData) {
  const user = await getAdminUser();
  if (!user) return { error: 'Please sign in again.' };
  if (user.source !== 'db') return { error: 'Your account is set in ADMIN_USERS (.env): change its password there (node scripts/admin-hash.mjs).' };
  const current = String(formData.get('current') ?? '');
  const next = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirm') ?? '');
  const row = await queryOne('SELECT id, password_hash FROM admin_users WHERE id = ?', [user.id]);
  if (!row || !(await bcrypt.compare(current, row.password_hash))) return { error: 'Your current password is not correct.' };
  const weak = passwordProblem(next);
  if (weak) return { error: weak };
  if (next !== confirm) return { error: 'The two new passwords are not the same.' };
  if (next === current) return { error: 'Please choose a password different from the current one.' };
  await query('UPDATE admin_users SET password_hash = ?, password_changed_at = CURRENT_TIMESTAMP(3) WHERE id = ?', [await hashPassword(next), user.id]);
  const fresh = await queryOne('SELECT password_changed_at FROM admin_users WHERE id = ?', [user.id]);
  await createAdminSession(user.email, new Date(fresh.password_changed_at).getTime());
  await logActivity(user, { action: 'password_changed', targetType: 'admin', targetId: user.id, summary: 'Changed own password' });
  return { ok: true, message: 'Your password has been changed. Other sessions are signed out.' };
}
