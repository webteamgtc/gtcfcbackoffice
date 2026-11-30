'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { can, checkAdminLogin, createAdminSession, deleteAdminSession, getAdminUser } from '@/lib/admin';
import { logActivity } from '@/lib/activity';
import { getApplication, getEncrypted } from '@/lib/adminData';
import { ADMIN_HOME, ADMIN_LOGIN } from '@/lib/adminRoutes';
import { asksWork, isPep, OPTIONS } from '@/lib/application';
import { decryptField } from '@/lib/fieldCrypto';
import { query, queryOne } from '@/lib/db';
import { openAccount } from '@/lib/accountOpening';
import { refreshVerification } from '@/lib/verification';
import { demoMode } from '@/lib/demo';
import { assessRisk, riskInputs } from '@/lib/riskAssessment';
import { getActiveMatrix } from '@/lib/riskMatrixStore';

const clientIp = async () => {
  const h = await headers();
  return (h.get('x-forwarded-for') ?? h.get('x-real-ip') ?? '').split(',')[0].trim();
};

/** The signed-in administrator if they may do `permission` → { user } | { error } */
async function allowed(permission) {
  const user = await getAdminUser();
  if (!user) return { error: 'Please sign in again.' };
  if (!can(user, permission)) return { error: 'Your role does not allow this.' };
  return { user };
}

export async function adminLogin(state, formData) {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  if (!email || !password) return { error: 'Please enter your email and password.', email };

  const res = await checkAdminLogin(email, password, await clientIp());
  if (!res.ok) {
    const error = {
      not_configured: 'Administrator access is not set up on this server yet.',
      locked: 'Too many attempts. Please wait 15 minutes and try again.',
      disabled: 'This account is disabled. Please ask a super admin.',
      invalid: 'Invalid email or password.'
    }[res.reason];
    console.warn(`[admin] failed sign-in for ${email} (${res.reason})`);
    if (res.reason !== 'not_configured') await logActivity({ email: email.toLowerCase().slice(0, 254) }, { action: 'login_failed', summary: `Failed sign-in (${res.reason})` });
    return { error, email };
  }
  await createAdminSession(res.email, res.stamp);
  await logActivity({ email: res.email }, { action: 'login', summary: 'Signed in' });
  redirect(ADMIN_HOME);
}

export async function adminLogout() {
  const user = await getAdminUser();
  if (user) await logActivity(user, { action: 'logout', summary: 'Signed out' });
  await deleteAdminSession();
  redirect(ADMIN_LOGIN);
}

/**
 * Shows one protected value (ID number or tax number) of an application. Only for an administrator whose role allows it,
 * one value at a time, and every reveal is recorded in the activity log (never the value itself).
 */
export async function revealSensitive(applicationId, field) {
  const { user, error } = await allowed('sensitive');
  if (error) return { error };
  if (!/^\d+$/.test(String(applicationId)) || !['idNumber', 'tin'].includes(field)) return { error: 'Not available.' };
  try {
    const row = await getEncrypted(applicationId);
    const cipher = row?.[field === 'idNumber' ? 'idNumberEncrypted' : 'tinEncrypted'];
    if (!cipher) return { error: 'Nothing stored.' };
    const value = decryptField(cipher);
    await logActivity(user, { action: 'reveal', targetType: 'application', targetId: applicationId, summary: `Viewed the ${field === 'idNumber' ? 'ID number' : 'tax number (TIN)'} of application #${applicationId}` });
    return { value };
  } catch (err) {
    console.error('[admin] reveal:', err.message);
    return { error: 'Could not read this value.' };
  }
}

/**
 * Records that compliance reviewed an application the risk matrix flagged (riskReview: PEP, high risk, overrides), so its
 * MAX account can be opened. Who and when are stored with the application and in the activity log.
 */
export async function approveRiskReview(applicationId) {
  const { user, error } = await allowed('review');
  if (error) return { error };
  if (!/^\d+$/.test(String(applicationId))) return { error: 'Not available.' };
  try {
    const res = await query('UPDATE client_applications SET riskReviewedAt = NOW(), riskReviewedBy = ? WHERE id = ? AND riskReview = 1 AND riskReviewedAt IS NULL', [user.email, applicationId]);
    if (res.affectedRows !== 1) return { error: 'Nothing to approve (already approved, or no review needed).' };
    // a MAX attempt blocked by the review may start again
    await query("UPDATE max_onboarding SET status = 'failed', attempts = 0 WHERE application_id = ? AND status = 'blocked'", [applicationId]);
    await logActivity(user, { action: 'risk_review_approved', targetType: 'application', targetId: applicationId, summary: `Approved the compliance review of application #${applicationId}` });
    revalidatePath(`${ADMIN_HOME}/applications/${applicationId}`);
    return { ok: true };
  } catch (err) {
    console.error('[admin] approve risk review:', err.message);
    return { error: 'Could not save the approval. Please try again.' };
  }
}

/**
 * Opens the client's account in MAX from the back office (src/lib/accountOpening.js: uploads, onboarding, then the e-mail
 * with the client's login details), or tries again after a failure. Only for a client Shufti Pro accepted. A failed or
 * blocked attempt is started afresh (the tries count again from 0); an account already open is left alone.
 * → { status: 'done' | 'processing' | 'failed' | 'blocked', message } | { error }
 */
export async function openMaxAccount(applicationId) {
  const { user, error } = await allowed('max');
  if (error) return { error };
  if (!/^\d+$/.test(String(applicationId))) return { error: 'Not available.' };
  try {
    const verification = demoMode() ? 'approved' : await refreshVerification(applicationId);
    if (verification !== 'approved') return { error: 'The client is not verified by Shufti Pro yet.' };
    await query("UPDATE max_onboarding SET status = 'failed', attempts = 0 WHERE application_id = ? AND status IN ('failed', 'blocked')", [applicationId]);
    const { status } = await openAccount(applicationId);
    const row = await queryOne('SELECT member_id, result_code, message FROM max_onboarding WHERE application_id = ?', [applicationId]).catch(() => null);
    await logActivity(user, {
      action: 'max_open',
      targetType: 'application',
      targetId: applicationId,
      summary: `Opened the MAX account of application #${applicationId}: ${status}${row?.member_id ? ` (member ${row.member_id})` : ''}`,
      details: { status, memberId: row?.member_id ?? null, resultCode: row?.result_code ?? null, message: status === 'done' ? null : (row?.message ?? null) }
    });
    revalidatePath(`${ADMIN_HOME}/applications/${applicationId}`);
    return { status };
  } catch (err) {
    console.error('[admin] open MAX account:', err.message);
    return { error: 'Could not open the account. Please try again.' };
  }
}

// ── client risk data ─────────────────────────────────────────────────────────────────────────────────────────────────

const RISK_RATINGS = ['Low', 'Medium', 'High'];
const snapshot = (rating, score, review) => ({ rating, score: score == null ? null : Number(score), review: Boolean(review) });
const clean = (v, max = 200) => String(v ?? '').trim().slice(0, max);

/**
 * Changes the risk data of one application (Risk assessment card → "Change risk data"). Every change needs a reason and is
 * kept in the application's risk history and the activity log with the before and after.
 *   mode 'answers'      corrects the answers the rating uses (PEP status, employment, industry, level, job title, source
 *                       of funds), then rates again with the matrix in force;
 *   mode 'override'     sets the rating and whether a compliance review is needed by hand (kept until cleared);
 *   mode 'clear'        removes a manual override;
 *   mode 'recalculate'  rates the stored answers again with the matrix in force (e.g. after the matrix changed).
 * When the result needs a review, an earlier approval is withdrawn (unless the override says no review is needed).
 */
export async function updateClientRisk(applicationId, input) {
  const { user, error } = await allowed('risk_edit');
  if (error) return { error };
  if (!/^\d+$/.test(String(applicationId))) return { error: 'Not available.' };
  const mode = input?.mode;
  if (!['answers', 'override', 'clear', 'recalculate'].includes(mode)) return { error: 'Unknown change.' };
  const reason = clean(input.reason, 500);
  if (reason.length < 5) return { error: 'Please give a reason for the change (at least 5 characters).' };

  try {
    const data = await getApplication(applicationId);
    if (!data) return { error: 'Application not found.' };
    const { app } = data;
    const prior = app.riskAssessment ?? {};
    const inputs = riskInputs(app);
    if (!inputs) return { error: 'This application was submitted before the questionnaire: there are no answers to rate.' };

    const before = snapshot(app.riskRating, app.riskScore, app.riskReview);
    const at = new Date().toISOString();
    const active = await getActiveMatrix();
    const changes = [];
    const updates = {};
    let questionnaire = app.questionnaire;
    let answers = inputs;

    if (mode === 'answers') {
      const a = input.answers ?? {};
      const next = { ...inputs };
      const pick = (k, list, label) => {
        if (a[k] === undefined) return null;
        const v = clean(a[k]);
        if (v && !list.includes(v)) return `${label}: "${v}" is not one of the answers.`;
        next[k] = v;
        return null;
      };
      const problems = [
        pick('pepStatus', OPTIONS.pepStatus, 'PEP status'),
        pick('employment', OPTIONS.employment, 'Employment status'),
        pick('industry', OPTIONS.industry, 'Industry'),
        pick('employmentLevel', OPTIONS.employmentLevel, 'Employment level'),
        pick('occupation', OPTIONS.occupation, 'Job title'),
        pick('sourceOfFunds', OPTIONS.sourceOfFunds, 'Source of funds')
      ].filter(Boolean);
      for (const k of ['industryOther', 'employmentLevelOther', 'occupationOther', 'sourceOfFundsOther']) if (a[k] !== undefined) next[k] = clean(a[k], 200);
      if (!next.pepStatus) problems.push('PEP status is required.');
      if (!next.employment) problems.push('Employment status is required.');
      const work = asksWork(next);
      if (work && !next.industry) problems.push('Industry is required for this employment status.');
      if (work && next.employment !== 'Self-Employed' && !next.employmentLevel) problems.push('Employment level is required for this employment status.');
      if (work && !next.occupation) problems.push('Job title is required for this employment status.');
      if (next.employment !== 'Student' && !next.sourceOfFunds) problems.push('Source of funds is required.');
      if (problems.length) return { error: problems.join(' ') };
      if (!work) Object.assign(next, { industry: '', industryOther: '', employmentLevel: '', employmentLevelOther: '', occupation: '', occupationOther: '' });
      if (next.industry !== 'Other') next.industryOther = '';
      if (next.employmentLevel !== 'Other') next.employmentLevelOther = '';
      if (next.occupation !== 'Other') next.occupationOther = '';
      if (next.sourceOfFunds !== 'Other') next.sourceOfFundsOther = '';

      const LABELS = { pepStatus: 'PEP status', employment: 'Employment status', industry: 'Industry', industryOther: 'Industry (other)', employmentLevel: 'Employment level', employmentLevelOther: 'Employment level (other)', occupation: 'Job title', occupationOther: 'Job title (other)', sourceOfFunds: 'Source of funds', sourceOfFundsOther: 'Source of funds (other)' };
      for (const k of Object.keys(LABELS)) if ((inputs[k] || '') !== (next[k] || '')) changes.push({ field: LABELS[k], from: inputs[k] || null, to: next[k] || null });
      if (!changes.length) return { error: 'Nothing was changed.' };
      answers = next;

      const nul = (v) => v || null;
      questionnaire = {
        ...questionnaire,
        educationAndEmployment: {
          ...questionnaire.educationAndEmployment,
          employment: nul(next.employment),
          industry: nul(next.industry),
          industryOther: nul(next.industryOther),
          employmentLevel: nul(next.employmentLevel),
          employmentLevelOther: nul(next.employmentLevelOther),
          jobTitle: nul(next.occupation),
          jobTitleOther: nul(next.occupationOther)
        },
        financialAndInvestmentProfile: { ...questionnaire.financialAndInvestmentProfile, sourceOfFunds: nul(next.sourceOfFunds), sourceOfFundsOther: nul(next.sourceOfFundsOther) },
        taxAndPep: { ...questionnaire.taxAndPep, pepStatus: nul(next.pepStatus) },
        correctedBy: user.email,
        correctedAt: at
      };
      Object.assign(updates, {
        questionnaire: JSON.stringify(questionnaire),
        employment: nul(next.employment),
        industry: nul(next.industry),
        industryOther: nul(next.industryOther),
        occupation: nul(next.occupation),
        occupationOther: nul(next.occupationOther),
        sourceOfFunds: next.sourceOfFunds === 'Other' ? `Other: ${next.sourceOfFundsOther}` : nul(next.sourceOfFunds),
        pep: isPep(next) ? 0 : 1
      });
    }

    // the calculated result (kept even under an override, so the card can show both)
    const calc = assessRisk(answers, active.matrix, { id: active.id, label: active.label });
    if (calc.reject) changes.push({ field: 'Result', from: null, to: 'Restricted country: the matrix would reject this client' });

    let override = mode === 'clear' ? null : (prior.override ?? null);
    if (mode === 'clear' && !prior.override) return { error: 'There is no manual override to remove.' };
    if (mode === 'override') {
      const rating = clean(input.rating);
      if (!RISK_RATINGS.includes(rating)) return { error: 'Please choose a rating.' };
      override = { rating, reviewNeeded: Boolean(input.reviewNeeded), reason, by: user.email, byName: user.name, at };
    }
    const rating = override ? override.rating : calc.rating;
    const review = override ? override.reviewNeeded : calc.manualReview;

    const history = [
      ...(Array.isArray(prior.history) ? prior.history : []),
      { at, by: user.email, byName: user.name, mode, reason, changes, from: before, to: snapshot(rating, calc.score, review), matrix: calc.matrixVersion }
    ].slice(-50);
    const assessment = {
      ...calc,
      classification: prior.classification ?? null,
      appropriateness: prior.appropriateness ?? null,
      assessedAt: prior.assessedAt ?? null,
      recalculatedAt: at,
      override,
      history
    };
    Object.assign(updates, { riskScore: calc.score, riskRating: rating, riskReview: review ? 1 : 0, riskAssessment: JSON.stringify(assessment) });

    // a new result that needs a review withdraws an earlier approval, unless the account is already open in MAX
    const max = await queryOne('SELECT status FROM max_onboarding WHERE application_id = ?', [applicationId]).catch(() => null);
    const changed = before.rating !== rating || before.review !== Boolean(review) || mode === 'answers';
    const approvalWithdrawn = Boolean(review && app.riskReviewedAt && max?.status !== 'done' && (changed || mode === 'override'));
    if (approvalWithdrawn) Object.assign(updates, { riskReviewedAt: null, riskReviewedBy: null });

    const cols = Object.keys(updates);
    await query(`UPDATE client_applications SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`, [...cols.map((c) => updates[c]), applicationId]);

    const after = snapshot(rating, calc.score, review);
    const action = { answers: 'risk_updated', override: 'risk_override', clear: 'risk_override', recalculate: 'risk_recalculated' }[mode];
    const what = {
      answers: `Changed the risk data of application #${applicationId}`,
      override: `Set the risk rating of application #${applicationId} to ${rating} by hand`,
      clear: `Removed the manual risk rating of application #${applicationId}`,
      recalculate: `Recalculated the risk of application #${applicationId} with ${active.label}`
    }[mode];
    await logActivity(user, {
      action,
      targetType: 'application',
      targetId: applicationId,
      summary: `${what}: ${before.rating ?? '—'} (${before.score ?? '—'}) → ${rating} (${calc.score})${approvalWithdrawn ? ', review approval withdrawn' : ''}`,
      details: { reason, changes, before, after, matrix: calc.matrixVersion, approvalWithdrawn, maxAccountOpen: max?.status === 'done' }
    });
    revalidatePath(`${ADMIN_HOME}/applications/${applicationId}`);
    return { ok: true, rating, score: calc.score, review, approvalWithdrawn, maxAccountOpen: max?.status === 'done' };
  } catch (err) {
    console.error('[admin] update client risk:', err.message);
    return { error: 'Could not save the change. Please try again.' };
  }
}
