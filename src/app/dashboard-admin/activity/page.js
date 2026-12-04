import Link from 'next/link';
import { requireAdminUser } from '@/lib/admin';
import { ACTIONS, activityAdmins, listActivity } from '@/lib/activity';
import { ADMIN_HOME } from '@/lib/adminRoutes';
import AdminShell from '../AdminShell';
import Icon from '../Icon';
import { ago, dateTime } from '../format';

export const dynamic = 'force-dynamic';

const first = (v) => (Array.isArray(v) ? v[0] : v) ?? '';
const href = (params) => {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) sp.set(k, v);
  const s = sp.toString();
  return `${ADMIN_HOME}/activity${s ? `?${s}` : ''}`;
};
const TONE = { login_failed: 'bad', reveal: 'warn', risk_override: 'warn', matrix_saved: 'info', admin_created: 'info', admin_updated: 'info', admin_password_reset: 'warn', export: 'warn' };
const show = (v) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function Target({ r }) {
  if (r.targetType === 'application' && r.targetId) return <Link className="ad-link" href={`${ADMIN_HOME}/applications/${r.targetId}`}>Application #{r.targetId}</Link>;
  if (r.targetType === 'risk_matrix') return <Link className="ad-link" href={`${ADMIN_HOME}/risk-matrix`}>Matrix v{r.targetId}</Link>;
  if (r.targetType === 'admin') return <span>Admin user #{r.targetId}</span>;
  return <span className="ad-muted">—</span>;
}

function Details({ d }) {
  if (!d) return null;
  const changes = Array.isArray(d.changes) ? d.changes : [];
  return (
    <details className="ad-log-details">
      <summary>Details</summary>
      {d.reason && (
        <p className="ad-muted">
          <strong>Reason:</strong> {d.reason}
        </p>
      )}
      {d.note && (
        <p className="ad-muted">
          <strong>Note:</strong> {d.note}
        </p>
      )}
      {d.before && d.after && (
        <p className="ad-muted">
          Rating {show(d.before.rating)} ({show(d.before.score)}, review {d.before.review ? 'yes' : 'no'}) → {show(d.after.rating)} ({show(d.after.score)}, review {d.after.review ? 'yes' : 'no'})
        </p>
      )}
      {changes.length > 0 && (
        <ul className="ad-changes">
          {changes.map((c, i) => (
            <li key={i}>
              {c.field ?? c.path}: <s>{show(c.from)}</s> → <strong>{show(c.to)}</strong>
            </li>
          ))}
          {d.more > 0 && <li>…and {d.more} more</li>}
        </ul>
      )}
      {!changes.length && !d.reason && !d.note && <pre>{JSON.stringify(d, null, 2)}</pre>}
    </details>
  );
}

export default async function ActivityPage({ searchParams }) {
  const user = await requireAdminUser('activity');
  const sp = await searchParams;
  const filter = { q: first(sp.q).slice(0, 80), admin: first(sp.admin), action: first(sp.action), target: first(sp.target), from: first(sp.from), to: first(sp.to) };

  let data;
  try {
    const [list, admins] = await Promise.all([listActivity(filter, first(sp.page)), activityAdmins()]);
    data = { list, admins };
  } catch (err) {
    console.error('[admin] activity:', err.message);
    return (
      <AdminShell admin={user.email} active="activity">
        <div className="ad-note ad-note-bad" role="alert">
          <strong>The activity log could not be read.</strong>
          <p>
            Run <code>npm run db:migrate</code> to create the admin_activity table, then reload the page.
          </p>
        </div>
      </AdminShell>
    );
  }
  const { list, admins } = data;
  const pageLink = (p) => href({ ...filter, page: p > 1 ? String(p) : '' });

  return (
    <AdminShell admin={user.email} active="activity">
      <section className="ad-page-head">
        <div>
          <h1>Activity log</h1>
          <p className="ad-muted">Everything done in the back office: who, when, on which record, and what changed. Entries can't be edited or deleted.</p>
        </div>
      </section>

      <section className="ad-card">
        <form className="ad-filters" method="get" action={`${ADMIN_HOME}/activity`}>
          <input className="ad-in" style={{ flex: '1 1 220px' }} type="search" name="q" defaultValue={filter.q} placeholder="Search summary, admin or application number" aria-label="Search" />
          <select name="admin" defaultValue={filter.admin} aria-label="Admin">
            <option value="">All admins</option>
            {admins.map((a) => (
              <option key={a.email} value={a.email}>
                {a.name ? `${a.name} (${a.email})` : a.email}
              </option>
            ))}
          </select>
          <select name="action" defaultValue={filter.action} aria-label="Action">
            <option value="">All actions</option>
            {Object.entries(ACTIONS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <label className="ad-ctl" style={{ flex: '0 1 150px' }}>
            From
            <input type="date" name="from" defaultValue={filter.from} />
          </label>
          <label className="ad-ctl" style={{ flex: '0 1 150px' }}>
            To
            <input type="date" name="to" defaultValue={filter.to} />
          </label>
          {filter.target && <input type="hidden" name="target" value={filter.target} />}
          <button className="ad-btn ad-btn-small" type="submit">
            <Icon name="search" size={15} /> Filter
          </button>
          {Object.values(filter).some(Boolean) && (
            <Link className="ad-btn ad-btn-ghost ad-btn-small" href={href({})}>
              Clear
            </Link>
          )}
        </form>
        <p className="ad-muted" style={{ marginBottom: 10 }}>
          {list.total} {list.total === 1 ? 'entry' : 'entries'}
          {filter.target ? ` for ${filter.target.replace(':', ' #')}` : ''}
        </p>

        <div className="ad-table-wrap">
          <table className="ad-table ad-table-tight">
            <thead>
              <tr>
                <th>When (Dubai)</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Record</th>
                <th>What happened</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {list.rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="ad-muted">
                    Nothing recorded{Object.values(filter).some(Boolean) ? ' for this filter' : ' yet'}.
                  </td>
                </tr>
              )}
              {list.rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {dateTime(r.createdAt)}
                    <small>{ago(r.createdAt)}</small>
                  </td>
                  <td>
                    <strong>{r.adminName || r.adminEmail}</strong>
                    {r.adminName && <small>{r.adminEmail}</small>}
                  </td>
                  <td>
                    <span className={`ad-pill ad-pill-${TONE[r.action] ?? 'ok'}`}>{ACTIONS[r.action] ?? r.action}</span>
                  </td>
                  <td>
                    <Target r={r} />
                  </td>
                  <td style={{ minWidth: 280 }}>
                    {r.summary}
                    <Details d={r.details} />
                  </td>
                  <td>
                    <small>{r.ip || '—'}</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {list.pages > 1 && (
          <nav className="ad-pager" aria-label="Pages">
            {list.page > 1 ? (
              <Link className="ad-btn ad-btn-ghost ad-btn-small" href={pageLink(list.page - 1)}>
                Newer
              </Link>
            ) : (
              <span />
            )}
            <span className="ad-muted">
              Page {list.page} of {list.pages}
            </span>
            {list.page < list.pages ? (
              <Link className="ad-btn ad-btn-ghost ad-btn-small" href={pageLink(list.page + 1)}>
                Older
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
    </AdminShell>
  );
}
