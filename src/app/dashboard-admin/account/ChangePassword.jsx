'use client';

import { useActionState } from 'react';
import { changeOwnPassword } from '../admins/actions';

export default function ChangePassword() {
  const [state, action, pending] = useActionState(changeOwnPassword, null);
  return (
    <form action={action} className="ad-mform" key={state?.ok ? 'done' : 'form'}>
      <label className="ad-ctl">
        Current password
        <input name="current" type="password" required autoComplete="current-password" />
      </label>
      <label className="ad-ctl">
        New password
        <input name="password" type="password" required minLength={10} maxLength={72} autoComplete="new-password" />
      </label>
      <label className="ad-ctl">
        New password again
        <input name="confirm" type="password" required minLength={10} maxLength={72} autoComplete="new-password" />
      </label>
      <div className="ad-actions">
        <button className="ad-btn ad-btn-small" type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Change password'}
        </button>
        {state?.error && <span className="ad-error-text">{state.error}</span>}
        {state?.ok && <span className="ad-ok-text">{state.message}</span>}
      </div>
    </form>
  );
}
