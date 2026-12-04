import { requireAdminUser, ROLES } from '@/lib/admin';
import AdminShell from '../AdminShell';
import ChangePassword from './ChangePassword';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const user = await requireAdminUser();
  return (
    <AdminShell admin={user.email} active="account">
      <section className="ad-page-head">
        <div>
          <h1>My account</h1>
          <p className="ad-muted">
            {user.name} · {user.email} · {ROLES[user.role]?.label}
          </p>
        </div>
      </section>
      <section className="ad-card ad-section" style={{ maxWidth: 560 }}>
        <header>
          <h2>Change password</h2>
          <p className="ad-muted">At least 10 characters, with letters and digits. Your other sessions are signed out.</p>
        </header>
        {user.source === 'db' ? (
          <ChangePassword />
        ) : (
          <p className="ad-muted">
            Your account is set in <code>ADMIN_USERS</code> on the server. Make a new entry with <code>node scripts/admin-hash.mjs</code> and restart the server.
          </p>
        )}
      </section>
    </AdminShell>
  );
}
