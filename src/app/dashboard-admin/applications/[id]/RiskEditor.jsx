'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateClientRisk } from '@/app/dashboard-admin/actions';

/**
 * "Change risk data" in the Risk assessment card: correct the answers the rating uses, set the rating by hand (or remove
 * that), or rate again with the matrix in force. Every change needs a reason; it is kept in the application's history and
 * the activity log (actions.js → updateClientRisk).
 */
const WORK = ['Employed', 'Self-Employed', 'Retired'];
const MODES = [
  { key: 'answers', label: 'Correct answers' },
  { key: 'override', label: 'Set rating by hand' },
  { key: 'recalculate', label: 'Recalculate' }
];

function Select({ label, value, onChange, list, empty = '—' }) {
  return (
    <label className="ad-ctl">
      {label}
      <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">{empty}</option>
        {list.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}
function Other({ label, value, onChange }) {
  return (
    <label className="ad-ctl">
      {label}
      <input value={value ?? ''} maxLength={200} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export default function RiskEditor({ applicationId, answers, options, override, maxOpen }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('answers');
  const [a, setA] = useState(answers ?? {});
  const [rating, setRating] = useState(override?.rating ?? 'Medium');
  const [reviewNeeded, setReviewNeeded] = useState(override?.reviewNeeded ?? true);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const set = (k) => (v) => setA((cur) => ({ ...cur, [k]: v }));
  const work = WORK.includes(a.employment);

  if (!answers) return null;

  const submit = (m = mode) =>
    start(async () => {
      setMsg(null);
      const payload = { mode: m, reason };
      if (m === 'answers') payload.answers = a;
      if (m === 'override') Object.assign(payload, { rating, reviewNeeded });
      const res = await updateClientRisk(applicationId, payload).catch(() => ({ error: 'Could not reach the server.' }));
      if (res?.error) return setMsg({ error: res.error });
      setMsg({
        ok: `Saved: ${res.rating} (${res.score})${res.review ? ', compliance review needed' : ''}${res.approvalWithdrawn ? '. The earlier review approval was withdrawn.' : '.'}${res.maxAccountOpen ? ' The MAX account is already open: update it in MAX too.' : ''}`
      });
      setReason('');
      router.refresh();
    });

  if (!open) {
    return (
      <div className="ad-actions">
        <button type="button" className="ad-btn ad-btn-ghost ad-btn-small" onClick={() => setOpen(true)}>
          Change risk data
        </button>
        {msg?.ok && <small className="ad-ok-text">{msg.ok}</small>}
      </div>
    );
  }

  return (
    <div className="ad-dialog">
      <div className="ad-chips" role="tablist">
        {MODES.map((m) => (
          <button key={m.key} type="button" role="tab" aria-selected={mode === m.key} className={`ad-chip${mode === m.key ? ' is-active' : ''}`} onClick={() => setMode(m.key)}>
            {m.label}
          </button>
        ))}
      </div>

      {mode === 'answers' && (
        <div className="ad-mform">
          <p className="ad-muted">Correct what the client answered (e.g. found in due diligence). The client is then rated again with the matrix in force.</p>
          <Select label="PEP status" value={a.pepStatus} onChange={set('pepStatus')} list={options.pepStatus} />
          <Select label="Employment status" value={a.employment} onChange={set('employment')} list={options.employment} />
          {work && (
            <>
              <Select label="Industry" value={a.industry} onChange={set('industry')} list={options.industry} />
              {a.industry === 'Other' && <Other label="Industry (other)" value={a.industryOther} onChange={set('industryOther')} />}
              {a.employment !== 'Self-Employed' && <Select label="Employment level" value={a.employmentLevel} onChange={set('employmentLevel')} list={options.employmentLevel} />}
              {a.employment !== 'Self-Employed' && a.employmentLevel === 'Other' && <Other label="Employment level (other)" value={a.employmentLevelOther} onChange={set('employmentLevelOther')} />}
              <Select label="Job title" value={a.occupation} onChange={set('occupation')} list={options.occupation} />
              {a.occupation === 'Other' && <Other label="Job title (other)" value={a.occupationOther} onChange={set('occupationOther')} />}
            </>
          )}
          {a.employment !== 'Student' && <Select label="Source of funds" value={a.sourceOfFunds} onChange={set('sourceOfFunds')} list={options.sourceOfFunds} />}
          {a.employment !== 'Student' && a.sourceOfFunds === 'Other' && <Other label="Source of funds (other)" value={a.sourceOfFundsOther} onChange={set('sourceOfFundsOther')} />}
        </div>
      )}

      {mode === 'override' && (
        <div className="ad-mform">
          <p className="ad-muted">Sets the rating regardless of the score until the manual rating is removed. The calculated rating stays visible next to it.</p>
          <Select label="Rating" value={rating} onChange={setRating} list={['Low', 'Medium', 'High']} empty="Choose…" />
          <label className="ad-check-inline">
            <input type="checkbox" checked={reviewNeeded} onChange={(e) => setReviewNeeded(e.target.checked)} /> Compliance review needed before the MAX account is opened
          </label>
          {override && (
            <button type="button" className="ad-btn ad-btn-ghost ad-btn-small" disabled={pending} onClick={() => submit('clear')}>
              Remove the manual rating (use the calculated one)
            </button>
          )}
        </div>
      )}

      {mode === 'recalculate' && <p className="ad-muted">Rates the stored answers again with the risk matrix in force now (e.g. after the matrix was changed).</p>}

      <label className="ad-ctl">
        Reason (kept in the log)
        <textarea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="e.g. EDD call 30 Nov: client confirmed they are a foreign PEP" />
      </label>
      {maxOpen && <p className="ad-muted">The MAX account is already open: a change here does not update MAX.</p>}
      <div className="ad-actions">
        <button type="button" className="ad-btn ad-btn-small" disabled={pending} onClick={() => submit()}>
          {pending ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          className="ad-btn ad-btn-ghost ad-btn-small"
          disabled={pending}
          onClick={() => {
            setOpen(false);
            setA(answers);
            setMsg(null);
          }}
        >
          Cancel
        </button>
      </div>
      {msg?.error && <small className="ad-error-text">{msg.error}</small>}
      {msg?.ok && <small className="ad-ok-text">{msg.ok}</small>}
    </div>
  );
}
