'use client';

/**
 * On /success: opens the client's MAX account (openMyAccount) and shows how it went. `initial`: the stored status
 * (src/lib/accountOpening.js → accountStatus), or null when nothing has been tried yet.
 * new/failed → it starts (or retries) on its own; processing → it checks again every few seconds.
 */
import { VERIFIED_THING } from '@/lib/verificationConfig';
import { useEffect, useState } from 'react';
import { openMyAccount } from '@/app/actions/account';
import StatusTrack from './StatusTrack';

export default function AccountOpening({ initial, email }) {
  const [status, setStatus] = useState(initial === 'done' || initial === 'blocked' ? initial : 'working');
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (status !== 'working') return;
    let cancelled = false;
    let timer;
    const run = async () => {
      const res = await openMyAccount().catch(() => ({ status: 'failed' }));
      if (cancelled) return;
      // another request is still opening it: look again shortly
      if (res.status === 'processing') timer = setTimeout(run, 4000);
      else setStatus(res.status === 'done' || res.status === 'blocked' ? res.status : 'failed');
    };
    run();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [status, tries]);

  // shown as a tracker of the whole journey (StatusTrack); what happens is the same as before
  const retry = (
    <button
      type="button"
      className="link-btn"
      onClick={() => {
        setStatus('working');
        setTries((n) => n + 1);
      }}
    >
      Try again
    </button>
  );
  const setup = {
    working: { state: 'current', title: 'Opening your account', text: 'This takes a few seconds.' },
    done: { state: 'done', title: 'Your account is open', text: 'Everything is set up.' },
    blocked: { state: 'waiting', title: 'Finishing your account setup', text: `Our team will contact you by email at ${email}.` },
    failed: { state: 'bad', title: 'We couldn’t open your account just now', text: 'This is usually temporary.', action: retry }
  }[status];
  return (
    <div role="status" aria-live="polite">
      <StatusTrack
        steps={[
          { state: 'done', title: 'Application submitted' },
          { state: 'done', title: 'Identity verified', text: `Your ${VERIFIED_THING} ${VERIFIED_THING.includes('and') ? 'are' : 'is'} confirmed.` },
          setup,
          status === 'done'
            ? { state: 'done', title: 'Login details sent', text: `We’ve emailed them to ${email}.` }
            : { state: 'todo', title: 'Login details by email', text: `We’ll send them to ${email}.` }
        ]}
      />
    </div>
  );
}
