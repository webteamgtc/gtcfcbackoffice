'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createAdminUser, resetAdminPassword, updateAdminUser } from './actions';

const PERMISSIONS = {
  view: 'View applications',
  export: 'Export CSV',
  sensitive: 'Reveal ID / tax numbers',
  review: 'Approve compliance reviews',
  max: 'Open MAX accounts',
  risk_edit: 'Change client risk data',
  matrix: 'Change the risk matrix',
  activity: 'See the activity log',
  admins: 'Manage admin users'
};
const fmt = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : 'Never');

function CreateForm({ roles }) {
  const [state, action, pending] = useActionState(createAdminUser, null);
  const v = state?.values ?? {};
  return (
    <section className="ad-card ad-section">
      <header>
        <h2>Add an admin user</h2>
        <p className="ad-muted">Give the person their e-mail and this first password; they can change it under “My account”.</p>
      </header>
      <form action={action} className="ad-mform" key={state?.ok ? state.message : 'form'}>
        <div className="ad-mform-row">
          <label className="ad-ctl">
            Name
            <input name="name" required maxLength={100} defaultValue={v.name} autoComplete="off" />
          </label>
          <label className="ad-ctl">
            E-mail
            <input name="email" type="email" required maxLength={254} defaultValue={v.email} autoComplete="off" />
          </label>
          <label className="ad-ctl">
            Role
            <select name="role" defaultValue={v.role || 'compliance'}>
              {roles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="ad-ctl">
            First password
            <input name="password" type="password" required minLength={10} maxLength={72} autoComplete="new-password" placeholder="10+ letters and digits" />
          </label>
        </div>
        <div className="ad-actions">
          <button className="ad-btn ad-btn-small" type="submit" disabled={pending}>
            {pending ? 'Adding…' : 'Add admin user'}
          </button>
          {state?.error && <span className="ad-error-text">{state.error}</span>}
          {state?.ok && <span className="ad-ok-text">{state.message}</span>}
        </div>
      </form>
    </section>
  );
}

function Row({ u, me, roles }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [pw, setPw] = useState('');
  const self = u.email === me;
  const run = (fn, ok) =>
    start(async () => {
      setMsg(null);
      const res = await fn().catch(() => ({ error: 'Could not reach the server.' }));
      setMsg(res?.error ? { error: res.error } : { ok });
      if (!res?.error) router.refresh();
    });

  return (
    <tr>
      <td>
        <strong>{u.name}</strong>
        <small>{u.email}</small>
        {self && <span className="ad-tag">You</span>}
      </td>
      <td>
        <select className="ad-in ad-in-sm" defaultValue={u.role} disabled={self || pending} onChange={(e) => run(() => updateAdminUser(u.id, { role: e.target.value }), 'Role changed.')} aria-label={`Role of ${u.name}`}>
          {roles.map((r) => (
            <option key={r.key} value={r.key}>
              {r.label}
            </option>
          ))}
        </select>
      </td>
      <td>{u.active ? <span className="ad-tag">Active</span> : <span className="ad-tag ad-tag-off">Disabled</span>}</td>
      <td>
        {fmt(u.lastLoginAt)}
        <small>Added {fmt(u.createdAt)}{u.createdBy ? ` by ${u.createdBy}` : ''}</small>
      </td>
      <td>
        <div className="ad-actions">
          {!self && (
            <button
              type="button"
              className="ad-btn ad-btn-ghost ad-btn-small"
              disabled={pending}
              onClick={() => {
                if (u.active && !window.confirm(`Disable ${u.name}? They are signed out at once and can't sign in until enabled again.`)) return;
                run(() => updateAdminUser(u.id, { active: !u.active }), u.active ? 'Disabled.' : 'Enabled.');
              }}
            >
              {u.active ? 'Disable' : 'Enable'}
            </button>
          )}
          {!self && (
            <button type="button" className="ad-btn ad-btn-ghost ad-btn-small" disabled={pending} onClick={() => setResetting((r) => !r)}>
              Reset password
            </button>
          )}
        </div>
        {resetting && (
          <div className="ad-actions" style={{ marginTop: 8 }}>
            <input className="ad-in ad-in-sm" type="password" autoComplete="new-password" placeholder="New password (10+ letters and digits)" value={pw} onChange={(e) => setPw(e.target.value)} style={{ maxWidth: 260 }} />
            <button
              type="button"
              className="ad-btn ad-btn-small"
              disabled={pending || !pw}
              onClick={() =>
                run(async () => {
                  const res = await resetAdminPassword(u.id, pw);
                  if (!res?.error) {
                    setPw('');
                    setResetting(false);
                  }
                  return res;
                }, 'Password reset; they are signed out everywhere.')
              }
            >
              Save
            </button>
          </div>
        )}
        {msg?.error && <small className="ad-error-text">{msg.error}</small>}
        {msg?.ok && <small className="ad-ok-text">{msg.ok}</small>}
      </td>
    </tr>
  );
}

export default function AdminUsers({ users, me, roles, envAdmins }) {
  return (
    <>
      <CreateForm roles={roles} />

      <section className="ad-card ad-section">
        <header>
          <h2>Accounts</h2>
          <p className="ad-muted">Disabling an account or changing its role signs that person out straight away. You can't disable or demote yourself.</p>
        </header>
        <div className="ad-table-wrap">
          <table className="ad-table ad-table-tight">
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {envAdmins.map((email) => (
                <tr key={`env-${email}`}>
                  <td>
                    <strong>{email}</strong>
                    <small>Set in ADMIN_USERS on the server (.env)</small>
                    {email === me && <span className="ad-tag">You</span>}
                  </td>
                  <td>Super admin</td>
                  <td>
                    <span className="ad-tag">Active</span>
                  </td>
                  <td>—</td>
                  <td>
                    <small className="ad-muted">Change in .env only</small>
                  </td>
                </tr>
              ))}
              {users.map((u) => (
                <Row key={u.id} u={u} me={me} roles={roles} />
              ))}
              {users.length === 0 && envAdmins.length === 0 && (
                <tr>
                  <td colSpan={5} className="ad-muted">
                    No accounts yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="ad-card ad-section">
        <header>
          <h2>What each role can do</h2>
        </header>
        <div className="ad-table-wrap">
          <table className="ad-mtable">
            <thead>
              <tr>
                <th>Permission</th>
                {roles.map((r) => (
                  <th key={r.key}>{r.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Object.entries(PERMISSIONS).map(([k, label]) => (
                <tr key={k}>
                  <td>{label}</td>
                  {roles.map((r) => (
                    <td key={r.key}>{r.can.includes(k) ? '✓' : '—'}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
