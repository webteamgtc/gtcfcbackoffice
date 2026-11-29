'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { approveRiskReview } from '@/app/dashboard-admin/actions';

/** "Approve after review" for an application the risk matrix sent to compliance review (src/lib/riskAssessment.js). */
export default function RiskReview({ applicationId }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  const approve = () => {
    if (!window.confirm('Confirm that compliance has reviewed this client (enhanced due diligence done) and the account may be opened.')) return;
    start(async () => {
      setError('');
      const res = await approveRiskReview(applicationId).catch(() => ({ error: 'Could not reach the server.' }));
      if (res?.error) setError(res.error);
      router.refresh();
    });
  };
  return (
    <div className="ad-field-row is-wide">
      <button type="button" className="ad-btn ad-btn-small" onClick={approve} disabled={pending}>
        {pending ? 'Saving…' : 'Approve after compliance review'}
      </button>
      {error && <small className="ad-error-text"> {error}</small>}
    </div>
  );
}
