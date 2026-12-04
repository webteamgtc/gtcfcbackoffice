import { requireAdminUser, ROLES } from '@/lib/admin';
import { query } from '@/lib/db';
import AdminShell from '../AdminShell';
import AdminUsers from './AdminUsers';

export const dynamic = 'force-dynamic';

const envEmails = () =>
  String(process.env.ADMIN_USERS ?? '')
    .split(',')
    .map((e) => e.slice(0, e.indexOf(':')).trim().toLowerCase())
    .filter((e) => e.includes('@'));

export default async function AdminUsersPage() {
  const user = await requireAdminUser('admins');
  let rows = null;
  try {
    rows = await query('SELECT id, email, name, role, active, last_login_at AS lastLoginAt, created_by AS createdBy, created_at AS createdAt FROM admin_users ORDER BY active DESC, name');
  } catch (err) {
    console.error('[admin] admin users:', err.message);
  }
  const roles = Object.entries(ROLES).map(([key, r]) => ({ key, label: r.label, can: r.can }));

  return (
    <AdminShell admin={user.email} active="admins">
      <section className="ad-page-head">
        <div>
          <h1>Admin users</h1>
          <p className="ad-muted">
            People who can sign in to the back office. Each person has their own e-mail and password, and everything they do is recorded in the activity log under their name.
          </p>
        </div>
      </section>
      {rows === null ? (
        <div className="ad-note ad-note-bad" role="alert">
          <strong>The admin_users table is missing.</strong>
          <p>
            Run <code>npm run db:migrate</code>, then reload the page.
          </p>
        </div>
      ) : (
        <AdminUsers
          me={user.email}
          roles={roles}
          envAdmins={envEmails()}
          users={rows.map((r) => ({ ...r, active: Boolean(r.active), lastLoginAt: r.lastLoginAt ? new Date(r.lastLoginAt).toISOString() : null, createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : null }))}
        />
      )}
    </AdminShell>
  );
}
