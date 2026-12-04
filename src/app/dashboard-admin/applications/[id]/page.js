import Link from 'next/link';
import { notFound } from 'next/navigation';
import { can, requireAdminUser } from '@/lib/admin';
import { activityFor } from '@/lib/activity';
import { ADMIN_HOME } from '@/lib/adminRoutes';
import { getApplication, VERIFICATION } from '@/lib/adminData';
import { OPTIONS } from '@/lib/application';
import { riskInputs } from '@/lib/riskAssessment';
import { refreshVerification } from '@/lib/verification';
import { demoMode } from '@/lib/demo';
import AdminShell, { StatusPill } from '../../AdminShell';
import CopyButton from '../../CopyButton';
import Icon from '../../Icon';
import { ago, avatarTone, countryLabel, dateOnly, dateTime, docTypeLabel, fileSize, fullName, initials, phoneLabel } from '../../format';
import MaxAccount from './MaxAccount';
import RevealField from './RevealField';
import RiskEditor from './RiskEditor';
import RiskReview from './RiskReview';

export const dynamic = 'force-dynamic';

const yesNo = (v) => (v === 1 || v === true || v === '1' || /^yes$/i.test(String(v)) ? 'Yes' : v === 0 || v === false || v === '0' || /^no$/i.test(String(v)) ? 'No' : '—');
const text = (v) => (v == null || v === '' ? '—' : String(v));
const withOther = (v, other) => (v === 'Other' && other ? `Other: ${other}` : text(v));

function Field({ label, children, wide }) {
  return (
    <div className={`ad-field-row${wide ? ' is-wide' : ''}`}>
      <dt>{label}</dt>
      <dd>{children ?? '—'}</dd>
    </div>
  );
}

/** `empty` → a slim card that says why there is nothing, instead of a grid of dashes. */
function Section({ title, hint, empty, children }) {
  if (empty) {
    return (
      <section className="ad-card ad-section ad-section-empty">
        <h2>{title}</h2>
        <p className="ad-muted">Not collected in the application form. {empty}</p>
      </section>
    );
  }
  return (
    <section className="ad-card ad-section">
      <header>
        <h2>{title}</h2>
        {hint && <p className="ad-muted">{hint}</p>}
      </header>
      <dl className="ad-grid">{children}</dl>
    </section>
  );
}

const FILE_LABELS = { idFront: 'ID document, front', idBack: 'ID document, back', poaFile: 'Proof of address', licenseFile: 'Business licence' };

export default async function ApplicationPage({ params }) {
  const user = await requireAdminUser('view');
  const admin = user.email;
  const canEditRisk = can(user, 'risk_edit');
  const canSeeActivity = can(user, 'activity');
  const { id } = await params;

  let record;
  try {
    // the current Shufti Pro decision first (a change in the Shufti back office may not have reached us by callback)
    if (/^\d+$/.test(String(id))) await refreshVerification(id);
    record = await getApplication(id);
  } catch (err) {
    console.error('[admin] application:', err.message);
    return (
      <AdminShell admin={admin} active="applications">
        <Link href={`${ADMIN_HOME}#applications`} className="ad-back">
          <Icon name="arrowLeft" size={16} /> All applications
        </Link>
        <div className="ad-note ad-note-bad" role="alert">
          <strong>The database could not be reached.</strong>
          <p>Reload the page in a moment.</p>
        </div>
      </AdminShell>
    );
  }
  if (!record) notFound();

  const { app, verification, files, documents, max } = record;
  const activity = canSeeActivity ? await activityFor('application', app.id, 12) : [];
  // the MAX account is opened by an administrator with the button in the MAX account card (MaxAccount.jsx)
  const approved = demoMode() || verification?.status === 'approved';
  const status = VERIFICATION[verification?.status ?? 'not_started'] ?? VERIFICATION.not_started;
  const corporate = app.accountType === 'corporate';
  const co = app.company;
  const rep = co?.authorisedPerson;
  const anyOf = (...keys) => keys.some((k) => app[k] != null && app[k] !== '');
  const noAddress = !anyOf('poaCountry', 'postalCode', 'address', 'proofDate');
  const noFinancial = !anyOf('education', 'employment', 'industry', 'occupation', 'employer', 'income', 'sourceOfFunds', 'investmentExperience', 'marketExperience', 'usCitizen', 'pep', 'questionnaire') && !app.hasTin;

  // the review checklist under the name: one glance tells what is done and what is missing
  const vs = verification?.status ?? 'not_started';
  const agreementsOk = app.agreements.length > 0 && app.agreements.every((a) => a.accepted);
  const fileCount = files.length + documents.length;
  const checklist = [
    { icon: 'phone', label: 'Mobile verified', state: app.phoneVerifiedAt ? 'ok' : 'todo', note: app.phoneVerifiedAt ? dateTime(app.phoneVerifiedAt) : 'Not verified' },
    { icon: 'mail', label: 'Email verified', state: app.emailVerifiedAt ? 'ok' : 'todo', note: app.emailVerifiedAt ? dateTime(app.emailVerifiedAt) : 'Not verified' },
    { icon: 'pen', label: 'Agreements signed', state: agreementsOk ? 'ok' : 'todo', note: agreementsOk ? 'All accepted' : 'Not accepted' },
    { icon: 'shield', label: 'Identity check', state: { approved: 'ok', pending: 'warn', started: 'warn', rejected: 'bad', resubmit: 'bad' }[vs] ?? 'todo', note: status.label },
    { icon: 'file', label: 'Documents on file', state: fileCount ? 'ok' : 'todo', note: fileCount ? `${fileCount} ${fileCount === 1 ? 'file' : 'files'}` : 'None yet' }
  ];
  const stateIcon = { ok: 'check', warn: 'clock', bad: 'x', todo: 'minus' };
  // the questionnaire (JSON) and its outcome; `pep` = 1 means the client declared they are NOT a PEP
  const q = app.questionnaire;
  const qe = q?.educationAndEmployment ?? {};
  const qf = q?.financialAndInvestmentProfile ?? {};
  const qt = q?.taxAndPep ?? {};
  const pepStatus = qt.pepStatus ?? (app.pep === 1 ? 'No (declared)' : app.pep === 0 ? 'Yes' : null);
  const isPep = Boolean(pepStatus) && !/^no/i.test(pepStatus);
  const risk = app.riskAssessment;
  const riskHold = Boolean(app.riskReview) && !app.riskReviewedAt;
  const RISK_TONE = { Low: 'ok', Medium: 'warn', High: 'bad' };
  const flags = [
    corporate && { tone: 'info', text: 'Corporate account' },
    app.riskRating && { tone: RISK_TONE[app.riskRating] ?? 'neutral', text: `${app.riskRating} risk` },
    riskHold && { tone: 'bad', text: 'Compliance review needed' },
    isPep && { tone: 'warn', text: 'Politically exposed person' },
    yesNo(app.usCitizen) === 'Yes' && { tone: 'warn', text: 'US citizen / tax resident' }
  ].filter(Boolean);

  return (
    <AdminShell admin={admin} active="applications">
      <Link href={`${ADMIN_HOME}#applications`} className="ad-back">
        <Icon name="arrowLeft" size={16} /> All applications
      </Link>

      <section className="ad-profile">
        <span className={`ad-avatar ad-avatar-lg ad-av-${avatarTone(app)}`}>{initials(app)}</span>
        <div className="ad-profile-main">
          <h1>{fullName(app)}</h1>
          <p className="ad-muted">
            {app.applicationReference ?? `Application #${app.id}`} · {corporate ? 'Corporate account' : 'Individual account'} · Submitted {dateTime(app.submittedAt)}
            {app.submittedAt ? ` (${ago(app.submittedAt)})` : ''}
          </p>
          <div className="ad-contact">
            <span>
              <Icon name="mail" size={15} />
              <a href={`mailto:${app.email}`}>{app.email}</a>
              <CopyButton value={app.email} label="Copy email" />
            </span>
            {app.phone && (
              <span>
                <Icon name="phone" size={15} />
                {phoneLabel(app.phone, app.phoneCountry || app.country)}
                <CopyButton value={phoneLabel(app.phone, app.phoneCountry || app.country)} label="Copy phone" />
              </span>
            )}
            <span>
              <Icon name="globe" size={15} />
              {countryLabel(app.country)}
            </span>
          </div>
          {flags.length > 0 && (
            <div className="ad-flags">
              {flags.map((f) => (
                <StatusPill key={f.text} tone={f.tone}>
                  {f.text}
                </StatusPill>
              ))}
            </div>
          )}
        </div>
        <div className="ad-profile-status">
          <span className="ad-muted">Verification</span>
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
          {app.applicationReference && <CopyButton value={app.applicationReference} label="Copy reference" />}
        </div>
      </section>

      <section className="ad-checklist" aria-label="Review checklist">
        {checklist.map((c) => (
          <div key={c.label} className={`ad-check ad-check-${c.state}`}>
            <span className="ad-check-icon">
              <Icon name={stateIcon[c.state]} size={16} />
            </span>
            <div>
              <strong>{c.label}</strong>
              <small>{c.note}</small>
            </div>
          </div>
        ))}
      </section>

      {riskHold && (
        <a href="#risk" className="ad-hold-banner">
          <Icon name="alert" size={18} />
          <span>
            <strong>Compliance review needed before the account can be opened</strong>
            <small>{risk?.reasons?.join(' · ')}</small>
          </span>
          <span className="ad-hold-go">
            Review <Icon name="arrow" size={15} />
          </span>
        </a>
      )}

      <div className="ad-cols">
        <div className="ad-col">
          <Section title="Personal information">
            {corporate ? (
              <>
                <Field label="Company name">{text(app.firstName)}</Field>
                <Field label="Date of incorporation">{dateOnly(app.dateOfBirth)}</Field>
              </>
            ) : (
              <>
                <Field label="First name">{text(app.firstName)}</Field>
                <Field label="Last name">{text(app.lastName)}</Field>
                <Field label="Date of birth">{dateOnly(app.dateOfBirth)}</Field>
              </>
            )}
            <Field label="Country of residence">{countryLabel(app.country)}</Field>
            <Field label="Nationality">{countryLabel(app.nationality)}</Field>
            <Field label="Partner code">{text(app.partnerCode)}</Field>
          </Section>

          <Section title="Contact details">
            <Field label="Email">{text(app.email)}</Field>
            <Field label="Email verified">{app.emailVerifiedAt ? dateTime(app.emailVerifiedAt) : 'Not verified'}</Field>
            <Field label="Mobile (WhatsApp)">{phoneLabel(app.phone, app.phoneCountry || app.country)}</Field>
            <Field label="Mobile verified">{app.phoneVerifiedAt ? dateTime(app.phoneVerifiedAt) : 'Not verified'}</Field>
            <Field label="IP address when applying">{text(app.registerIp)}</Field>
          </Section>

          <Section title="Residential address">
            <Field label="House / Flat number">{text(app.flatNumber)}</Field>
            <Field label="House / Building name">{text(app.buildingName)}</Field>
            <Field label="Street address" wide>{text(app.streetAddress)}</Field>
            <Field label="City / Emirate">{text(app.city)}</Field>
          </Section>

          <Section title="Identity" hint="Protected values stay hidden until you reveal them. Each reveal is recorded.">
            <Field label="ID type">{app.idType ? docTypeLabel(app.idType) : '—'}</Field>
            <Field label="ID number">{app.hasIdNumber ? <RevealField applicationId={String(app.id)} field="idNumber" /> : '—'}</Field>
            <Field label="Name on the document">{[app.idFirstName, app.idLastName].filter(Boolean).join(' ') || '—'}</Field>
          </Section>

          <Section title="Proof of address" empty={noAddress ? 'Check the identity verification result on the right, or the files uploaded by the client.' : ''}>
            <Field label="Country">{countryLabel(app.poaCountry)}</Field>
            <Field label="Postal code">{text(app.postalCode)}</Field>
            <Field label="Document date">{dateOnly(app.proofDate)}</Field>
            <Field label="Address" wide>{text(app.address)}</Field>
          </Section>

          {q ? (
            <>
              {/* the questionnaire, in the parts the client answered it */}
              <Section title="Education and employment" hint="Questionnaire, part 1 of 4">
                <Field label="Education">{text(app.education)}</Field>
                <Field label="Employment">{text(app.employment)}</Field>
                <Field label="Industry">{withOther(app.industry, app.industryOther)}</Field>
                <Field label="Employment level">{withOther(qe.employmentLevel, qe.employmentLevelOther)}</Field>
                <Field label="Job title">{withOther(app.occupation, app.occupationOther)}</Field>
                <Field label="Employer">{text(app.employer)}</Field>
                {app.previousEmployment && <Field label="Previous employment">{text(app.previousEmployment)}</Field>}
                <Field label="Years of experience">{text(app.experienceYears)}</Field>
              </Section>
              <Section title="Financial and investment profile" hint="Questionnaire, part 2 of 4 · amounts in USD" empty={app.employment === 'Student' ? 'Not asked: the client is a student.' : ''}>
                <Field label="Annual income">{text(app.income)}</Field>
                <Field label="Liquid assets">{text(qf.liquidAssetsUsd)}</Field>
                <Field label="Initial deposit">{text(qf.initialDepositUsd)}</Field>
                <Field label="Source of wealth">{withOther(qf.sourceOfWealth, qf.sourceOfWealthOther)}</Field>
                <Field label="Source of funds">{text(app.sourceOfFunds)}</Field>
              </Section>
              <Section title="Knowledge and experience" hint="Questionnaire, part 3 of 4">
                <Field label="Expert knowledge of investment">{text(qf.expertKnowledge)}</Field>
                <Field label="Regulated financial institution (last 2 years)">{text(qf.regulatedEmploymentLast2Years)}</Field>
                <Field label="Purpose of investment">{withOther(qf.investmentPurpose, qf.investmentPurposeOther)}</Field>
                <Field label="Trading experience">{text(app.investmentExperience)}</Field>
                <Field label="Independent product experience">{text(qf.independentProductExperience)}</Field>
              </Section>
              <Section title="Tax and PEP" hint="Questionnaire, part 4 of 4">
                <Field label="US citizen / tax resident">{yesNo(app.usCitizen)}</Field>
                <Field label="Tax resident of a country">{qt.taxResident === 'Yes' ? `Yes: ${countryLabel(qt.taxCountry)}` : text(qt.taxResident)}</Field>
                <Field label="Tax identification number">{app.hasTin ? <RevealField applicationId={String(app.id)} field="tin" /> : '—'}</Field>
                <Field label="Politically exposed person">{text(pepStatus)}</Field>
              </Section>
            </>
          ) : (
            <Section title="Financial profile" empty={noFinancial ? 'The questionnaire step is switched off for now.' : ''}>
            <Field label="Education">{text(app.education)}</Field>
            <Field label="Employment">{text(app.employment)}</Field>
            <Field label="Industry">{withOther(app.industry, app.industryOther)}</Field>
            {q && <Field label="Employment level">{withOther(qe.employmentLevel, qe.employmentLevelOther)}</Field>}
            <Field label={q ? 'Job title' : 'Occupation'}>{withOther(app.occupation, app.occupationOther)}</Field>
            <Field label="Employer">{text(app.employer)}</Field>
            {app.previousEmployment && <Field label="Previous employment">{text(app.previousEmployment)}</Field>}
            <Field label="Years of experience">{text(app.experienceYears)}</Field>
            <Field label="Annual income (USD)">{text(app.income)}</Field>
            {q && <Field label="Liquid assets (USD)">{text(qf.liquidAssetsUsd)}</Field>}
            {q && <Field label="Initial deposit (USD)">{text(qf.initialDepositUsd)}</Field>}
            {q && <Field label="Source of wealth">{withOther(qf.sourceOfWealth, qf.sourceOfWealthOther)}</Field>}
            <Field label="Source of funds">{text(app.sourceOfFunds)}</Field>
            {q && <Field label="Expert knowledge of investment">{text(qf.expertKnowledge)}</Field>}
            {q && <Field label="Regulated financial institution (last 2 years)">{text(qf.regulatedEmploymentLast2Years)}</Field>}
            {q && <Field label="Purpose of investment">{withOther(qf.investmentPurpose, qf.investmentPurposeOther)}</Field>}
            <Field label={q ? 'Trading experience' : 'Investment experience'}>{text(app.investmentExperience)}</Field>
            {q ? <Field label="Independent product experience">{text(qf.independentProductExperience)}</Field> : <Field label="Market experience">{text(app.marketExperience)}</Field>}
            <Field label="US citizen / tax resident">{yesNo(app.usCitizen)}</Field>
            {q && <Field label="Tax resident of a country">{qt.taxResident === 'Yes' ? `Yes: ${countryLabel(qt.taxCountry)}` : text(qt.taxResident)}</Field>}
            <Field label="Tax identification number">{app.hasTin ? <RevealField applicationId={String(app.id)} field="tin" /> : '—'}</Field>
            <Field label="Politically exposed person">{text(pepStatus)}</Field>
          </Section>
          )}

          {app.declarations.length > 0 && (
            <section className="ad-card ad-section">
              <header>
                <h2>Declarations</h2>
                <p className="ad-muted">As shown to the client and confirmed on {dateTime(app.submittedAt)}.</p>
              </header>
              <details className="ad-decl">
                <summary>
                  <StatusPill tone={app.declarations.every((d) => d.accepted) ? 'ok' : 'warn'}>
                    {app.declarations.filter((d) => d.accepted).length} of {app.declarations.length} confirmed
                  </StatusPill>
                  {app.declarations.some((d) => !d.accepted) && <span className="ad-muted"> Not confirmed: {app.declarations.filter((d) => !d.accepted).length}</span>}
                  <span className="ad-decl-toggle">Show the wording</span>
                </summary>
                <ul className="ad-declarations">
                  {app.declarations.map((d) => (
                    <li key={d.key} className={d.accepted ? 'is-on' : 'is-off'}>
                      <Icon name={d.accepted ? 'check' : 'x'} size={14} /> {d.text}
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          )}

          {corporate && co && (
            <>
              <Section title="Company">
                <Field label="Company name">{text(co.name)}</Field>
                <Field label="Registration number">{text(co.registrationNumber)}</Field>
                <Field label="Registration date">{dateOnly(co.registrationDate)}</Field>
                <Field label="Country">{countryLabel(co.registrationCountry)}</Field>
                <Field label="City">{text(co.registrationCity)}</Field>
                <Field label="Postal code">{text(co.postalCode)}</Field>
                <Field label="Registered address" wide>{text(co.registrationAddress)}</Field>
                <Field label="Secondary phone">{text(co.secondaryPhone)}</Field>
                <Field label="Licence">{[co.license?.companyName, co.license?.registrationNumber].filter(Boolean).join(' · ') || '—'}</Field>
              </Section>
              <Section title="Authorised person">
                <Field label="Name">{text(rep?.name)}</Field>
                <Field label="Passport">{text(rep?.passport)}</Field>
                <Field label="Nationality">{countryLabel(rep?.nationality)}</Field>
                <Field label="Shareholding">{rep?.shareholdingRatio != null ? `${rep.shareholdingRatio}%` : '—'}</Field>
                <Field label="Email">{text(rep?.email)}</Field>
                <Field label="Phone">{text(rep?.phone)}</Field>
                <Field label="Occupation">{text(rep?.occupation)}</Field>
                <Field label="Residential address" wide>{text(rep?.residentialAddress)}</Field>
              </Section>
              {Array.isArray(co.shareholders) && co.shareholders.length > 0 && (
                <section className="ad-card ad-section">
                  <header>
                    <h2>Shareholders</h2>
                  </header>
                  <div className="ad-table-wrap">
                    <table className="ad-table ad-table-tight">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Passport</th>
                          <th>Nationality</th>
                          <th>Share</th>
                        </tr>
                      </thead>
                      <tbody>
                        {co.shareholders.map((s, i) => (
                          <tr key={i}>
                            <td>{text(s.name)}</td>
                            <td>{text(s.passport)}</td>
                            <td>{countryLabel(s.nationality)}</td>
                            <td>{s.ratio != null ? `${s.ratio}%` : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        <aside className="ad-col ad-col-side">
          {/* risk assessment first: it decides whether the account may be opened (design only; same data as before) */}
          <section className={`ad-card ad-section ad-risk${riskHold ? ' is-held' : ''}`} id="risk">
            <header>
              <h2>Risk assessment</h2>
              <p className="ad-muted">{risk ? 'Risk rating matrix, from the questionnaire.' : 'Submitted before the questionnaire: MAX gets the default values.'}</p>
            </header>
            {risk && (
              <>
                <div className="ad-risk-head">
                  <div>
                    <small>Rating</small>
                    <StatusPill tone={RISK_TONE[app.riskRating] ?? 'neutral'}>{app.riskRating}</StatusPill>
                  </div>
                  <div>
                    <small>Score</small>
                    <strong>{Number(app.riskScore).toFixed(2)}</strong>
                  </div>
                  <div>
                    <small>Review</small>
                    <strong className="ad-risk-review">{riskHold ? 'Needed' : app.riskReviewedAt ? 'Approved' : 'Not needed'}</strong>
                  </div>
                </div>
                {/* where the score sits on the matrix's bands: Low under 2, Medium 2–5.99, High 6 and over (scale 0–8) */}
                <div className="ad-risk-scale" aria-hidden="true">
                  <span className="is-low" />
                  <span className="is-medium" />
                  <span className="is-high" />
                  <i style={{ left: `${Math.min(100, (Number(app.riskScore) / 8) * 100)}%` }} />
                </div>
                <div className="ad-risk-scale-labels" aria-hidden="true">
                  <span>Low</span>
                  <span>Medium</span>
                  <span>High</span>
                </div>
                {risk.reasons.length > 0 && (
                  <div className="ad-risk-reasons">
                    <strong>{riskHold ? 'Why it needs a review' : 'Review reasons'}</strong>
                    <ul>
                      {risk.reasons.map((r) => (
                        <li key={r}>
                          <Icon name="alert" size={14} /> {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {app.riskReview ? (
                  app.riskReviewedAt ? (
                    <p className="ad-risk-approved">
                      <Icon name="check" size={14} /> Approved by {text(app.riskReviewedBy)} on {dateTime(app.riskReviewedAt)}
                    </p>
                  ) : (
                    can(user, 'review') && (
                      <dl className="ad-grid ad-grid-one">
                        <RiskReview applicationId={String(app.id)} />
                      </dl>
                    )
                  )
                ) : null}
                <table className="ad-table ad-table-tight ad-risk-table">
                  <thead>
                    <tr>
                      <th>Factor</th>
                      <th>Rating</th>
                      <th className="ad-right">Weight</th>
                    </tr>
                  </thead>
                  <tbody>
                    {risk.factors.map((f) => (
                      <tr key={f.factor}>
                        <td>
                          <span className="ad-cell-main">{f.factor}</span>
                          <small>{f.factor === 'Residency' || f.factor === 'Nationality' ? countryLabel(String(f.answer).slice(0, 2)) + String(f.answer).slice(2) : f.answer}</small>
                        </td>
                        <td>
                          <span className={`ad-risk-dot is-${String(f.rating).toLowerCase()}`}>{f.rating}</span>
                        </td>
                        <td className="ad-right ad-num">{f.weightage}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="ad-risk-profile">
                  <div>
                    <small>Classification</small>
                    <strong>{text(app.clientClassification)}</strong>
                    {risk.classification?.reasons?.length > 0 && <span>{risk.classification.reasons.join('; ')}</span>}
                  </div>
                  <div className={app.appropriate === 0 || app.appropriate === false ? 'is-warn' : ''}>
                    <small>Appropriateness</small>
                    <strong>{app.appropriate == null ? '—' : app.appropriate ? 'Appropriate' : 'Not appropriate'}</strong>
                    <span>{risk.appropriateness?.met?.length ?? 0} of 3 criteria met{app.appropriate === 0 || app.appropriate === false ? ' · client chose to continue' : ''}</span>
                  </div>
                </div>
                {risk.override && (
                  <div className="ad-override">
                    <strong>Rating set by hand: {risk.override.rating}</strong>
                    {' · '}review {risk.override.reviewNeeded ? 'needed' : 'not needed'}
                    <small style={{ display: 'block' }}>
                      By {risk.override.byName || risk.override.by} on {dateTime(risk.override.at)} · calculated: {risk.rating} ({Number(risk.score).toFixed(2)})
                    </small>
                    <small style={{ display: 'block' }}>Reason: {risk.override.reason}</small>
                  </div>
                )}
                <p className="ad-muted" style={{ fontSize: 12.5 }}>
                  Rated with {risk.matrixVersion?.label ?? 'the default matrix'}
                  {risk.recalculatedAt ? ` · last changed ${dateTime(risk.recalculatedAt)}` : ''}
                  {q?.correctedBy ? ` · answers corrected by ${q.correctedBy}` : ''}
                </p>
                {canEditRisk && (
                  <RiskEditor
                    applicationId={String(app.id)}
                    answers={riskInputs(app)}
                    override={risk.override ?? null}
                    maxOpen={max?.status === 'done'}
                    options={{
                      pepStatus: OPTIONS.pepStatus,
                      employment: OPTIONS.employment,
                      industry: OPTIONS.industry,
                      employmentLevel: OPTIONS.employmentLevel,
                      occupation: OPTIONS.occupation,
                      sourceOfFunds: OPTIONS.sourceOfFunds
                    }}
                  />
                )}
                {risk.history?.length > 0 && (
                  <details className="ad-log-details">
                    <summary>Risk change history ({risk.history.length})</summary>
                    <ul className="ad-history" style={{ marginTop: 8 }}>
                      {[...risk.history].reverse().map((h, i) => (
                        <li key={i}>
                          <strong>
                            {h.from?.rating ?? '—'} → {h.to?.rating}
                          </strong>{' '}
                          ({h.to?.score}) · {{ answers: 'answers corrected', override: 'set by hand', clear: 'manual rating removed', recalculate: 'recalculated' }[h.mode] ?? h.mode}
                          <small>
                            {h.byName || h.by} · {dateTime(h.at)} · {h.matrix?.label}
                          </small>
                          <small>Reason: {h.reason}</small>
                          {h.changes?.length > 0 && (
                            <ul className="ad-changes">
                              {h.changes.map((c, j) => (
                                <li key={j}>
                                  {c.field}: <s>{text(c.from)}</s> → <strong>{text(c.to)}</strong>
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </section>

          {canSeeActivity && (
            <section className="ad-card ad-section">
              <header>
                <h2>Activity</h2>
                <p className="ad-muted">What admins did on this application.</p>
              </header>
              {activity.length === 0 ? (
                <p className="ad-muted">Nothing recorded yet.</p>
              ) : (
                <ul className="ad-history">
                  {activity.map((a) => (
                    <li key={a.id}>
                      {a.summary}
                      <small>
                        {a.adminName || a.adminEmail} · {dateTime(a.createdAt)}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
              <p style={{ marginTop: 10 }}>
                <Link className="ad-link" href={`${ADMIN_HOME}/activity?target=application:${app.id}`}>
                  Full activity log for this application
                </Link>
              </p>
            </section>
          )}

          <section className="ad-card ad-section">
            <header>
              <h2>Identity verification</h2>
              <p className="ad-muted">Result from {verification?.provider === 'shufti' ? 'Shufti Pro' : verification ? 'Sumsub (before Shufti Pro)' : 'Shufti Pro'}.</p>
            </header>
            {verification ? (
              <dl className="ad-grid ad-grid-one">
                <Field label="Status">
                  <StatusPill tone={status.tone}>{status.label}</StatusPill>
                </Field>
                <Field label={verification.provider === 'shufti' ? 'Last event' : 'Review'}>{text(verification.review_status)}</Field>
                <Field label="Answer">{text(verification.review_answer)}</Field>
                {verification.reject_type && <Field label="Rejection type">{text(verification.reject_type)}</Field>}
                {verification.reject_labels.length > 0 && <Field label="Reasons">{verification.reject_labels.join(', ')}</Field>}
                {verification.moderation_comment && <Field label="Reviewer comment" wide>{verification.moderation_comment}</Field>}
                {verification.client_comment && <Field label="Message to client" wide>{verification.client_comment}</Field>}
                <Field label={verification.provider === 'shufti' ? 'Checks' : 'Level'}>{text(verification.level_name)}</Field>
                <Field label={verification.provider === 'shufti' ? 'Shufti reference' : 'Applicant ID'}>
                  <code>{text(verification.applicant_id)}</code>
                </Field>
                <Field label="Last update">{dateTime(verification.updated_at ?? verification.last_event_at)}</Field>
              </dl>
            ) : (
              <p className="ad-muted">The client has not started the identity check yet.</p>
            )}
          </section>

          {/* the signed copies stored in OSS at submission (src/lib/signedAgreement.js); hidden when there are none */}
          {app.agreements.some((a) => a.file) && (
            <section className="ad-card ad-section">
              <header>
                <h2>Signed agreements</h2>
                <p className="ad-muted">The client’s signed copies. Opens in a new tab.</p>
              </header>
              <ul className="ad-files">
                {app.agreements.map(
                  (a, n) =>
                    a.file && (
                      <li key={n}>
                        <div>
                          <strong>{a.title}</strong>
                          <small>Signed {dateTime(a.acceptedAt ?? app.submittedAt)}</small>
                        </div>
                        <span>
                          <a className="ad-btn ad-btn-small" href={`${ADMIN_HOME}/files/${app.id}?kind=agreement&n=${n}`} target="_blank" rel="noreferrer">
                            View
                          </a>
                          <a className="ad-btn ad-btn-small ad-btn-ghost" href={`${ADMIN_HOME}/files/${app.id}?kind=agreement&n=${n}&download=1`}>
                            Download
                          </a>
                        </span>
                      </li>
                    )
                )}
              </ul>
            </section>
          )}

          <section className="ad-card ad-section">
            <header>
              <h2>MAX account</h2>
              <p className="ad-muted">Opening it e-mails the client their login details.</p>
            </header>
            <MaxAccount
              applicationId={String(app.id)}
              max={max}
              approved={approved}
              riskHold={riskHold}
              emailedAt={max?.password_emailed_at ? dateTime(max.password_emailed_at) : null}
              updatedAt={max?.updated_at ? dateTime(max.updated_at) : null}
            />
          </section>

          <section className="ad-card ad-section">
            <header>
              <h2>Files from the application</h2>
              <p className="ad-muted">Opens in a new tab. Only you can see these.</p>
            </header>
            {files.length === 0 ? (
              <p className="ad-muted">No files.</p>
            ) : (
              <ul className="ad-files">
                {files.map((f) => (
                  <li key={f.id}>
                    <div>
                      <strong>{FILE_LABELS[f.field] ?? docTypeLabel(f.doc_type)}</strong>
                      <small>
                        {f.filename} · {fileSize(f.size)}
                      </small>
                    </div>
                    <span>
                      <a className="ad-btn ad-btn-small" href={`${ADMIN_HOME}/files/${f.id}?kind=form`} target="_blank" rel="noreferrer">
                        View
                      </a>
                      <a className="ad-btn ad-btn-small ad-btn-ghost" href={`${ADMIN_HOME}/files/${f.id}?kind=form&download=1`}>
                        Download
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {documents.length > 0 && (
            <section className="ad-card ad-section">
              <header>
                <h2>Uploaded later by the client</h2>
              </header>
              <ul className="ad-files">
                {documents.map((d) => (
                  <li key={d.id}>
                    <div>
                      <strong>{docTypeLabel(d.doc_type)}</strong>
                      <small>
                        {d.filename} · {fileSize(d.size)} · {dateOnly(d.uploaded_at)} · {text(d.review_status)}
                      </small>
                    </div>
                    <span>
                      <a className="ad-btn ad-btn-small" href={`${ADMIN_HOME}/files/${d.id}?kind=doc`} target="_blank" rel="noreferrer">
                        View
                      </a>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="ad-card ad-section">
            <header>
              <h2>Agreements</h2>
              <p className="ad-muted">What the client read and signed.</p>
            </header>
            {app.agreements.length === 0 ? (
              <p className="ad-muted">Nothing recorded.</p>
            ) : (
              <ul className="ad-agreements">
                {app.agreements.map((a, i) => (
                  <li key={i}>
                    <strong>{a.title}</strong>
                    <span className={`ad-tick${a.accepted ? ' is-yes' : ''}`}>{a.accepted ? 'Accepted' : 'Not accepted'}</span>
                    <small>
                      {a.read === undefined ? '' : a.read ? 'Opened and read · ' : 'Not opened · '}
                      {a.acceptedAt ? dateTime(a.acceptedAt) : ''}
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </AdminShell>
  );
}
