import VerificationResult, { requireOutcome } from '@/app/components/VerificationResult';
import { BRAND } from '@/lib/brand';
import StatusTrack from '@/app/components/StatusTrack';
import '@/app/apply/apply.css';

export const metadata = {
  title: 'Verification Unsuccessful',
  description: `We could not verify your identity this time. Please try again or contact ${BRAND.name} for help.`
};

/**
 * Shufti Pro declined the client (redirected here by ShuftiVerification): for good ('rejected') or asking for new documents
 * ('resubmit'); `user.verificationStatus` tells the two apart. Add the follow-up for rejected clients here.
 */
export default async function FailedPage() {
  const user = await requireOutcome('rejected', 'resubmit');
  return (
    <VerificationResult user={user} status="rejected">
      <div className="result-next">
        <h3>What happens next</h3>
        <StatusTrack
          label="Your application"
          steps={[
            { state: 'done', title: 'Application submitted' },
            {
              state: 'bad',
              title: user.verificationStatus === 'resubmit' ? 'New documents needed' : 'Identity not verified',
              text: 'We were unable to verify the documents you provided.'
            },
            { state: 'waiting', title: 'Our team will contact you', text: `By email at ${user.email}, with the next steps.` }
          ]}
        />
        {BRAND.supportEmail && (
          <p>
            Questions? Write to <a href={`mailto:${BRAND.supportEmail}`}>{BRAND.supportEmail}</a>.
          </p>
        )}
      </div>
    </VerificationResult>
  );
}
