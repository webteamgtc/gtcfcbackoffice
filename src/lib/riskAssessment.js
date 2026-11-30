// Client risk rating: "Risk Rating Matrix" (public/Risk Rating Matrix - Country Risk Matrix*.pdf), computed from the
// application on submit (src/app/actions/application.js) and stored with it. Pure, so it can be tested and reused.
// The numbers come from a matrix (src/lib/riskMatrix.js): the defaults, or the version compliance saved in the back office.
//
// Each factor gives a rating, a score and a weightage (the score × the factor's weight); the total weightage decides the
// rating (defaults: Low 0–1.99 · Medium 2–5.99 · High 6+).
//   Residency          Low 3 · Medium 6 · High 12 · Restricted 50          (weight 0.1)   Restricted → REJECT
//   Nationality        Low 2 · Medium 4 · High 6  · Restricted 50          (weight 0.1)   Restricted → REJECT
//   Delivery channel   online: Medium 6                                    (weight 0.1)
//   Sanction (PEP)     local PEP High 12 · foreign PEP Medium 6 · not a PEP 0
//   Occupation         employed / retired: industry score × 0.1 (executive / board), 0.075 (senior manager), 0.05 (other);
//                      self-employed: industry score × 0.1; student Medium 6; unemployed / homemaker High 12
//   Source of income   salary, savings / investments Low 3 · pension Medium 6 · inheritance / gift, other High 12
//                      (students are not asked: no factor, no "not answered" penalty)
// Automatic overrides from the matrix: Financial Services, unemployed, homemaker → HIGH and manual review; casinos and
// "Other" (free text) → manual review. Our additions, so nothing risky opens an account unseen: a PEP, a job title the
// occupation list flags "High – EDD", an unconfirmed conflict-of-interest declaration, and any High total also need a
// compliance review before the MAX account is opened (each can be switched off in the matrix).
import { restrictedRegion, COUNTRY_RISK_VERSION } from '@/lib/countryRisk';
import { asksFinancial, asksWork, isPep } from '@/lib/application';
import { DEFAULT_MATRIX } from '@/lib/riskMatrix';

export const RISK_VERSION = `GTC Risk Rating Matrix (draft for compliance approval) · ${COUNTRY_RISK_VERSION}`;

const round = (n) => Math.round(n * 1000) / 1000;
export const ratingOf = (total, m = DEFAULT_MATRIX) => (total >= m.thresholds.high ? 'High' : total >= m.thresholds.medium ? 'Medium' : 'Low');

/** 'Low' | 'Medium' | 'High' | 'Restricted' of an ISO alpha-2 code in a matrix. */
export const countryRiskIn = (m, code) => m.countries[String(code ?? '').toUpperCase()] ?? m.rules.unknownCountry ?? 'High';

/**
 * The risk assessment of an application (form values or the answers of a stored one, see riskInputs) →
 * { version, matrixVersion, score, rating, manualReview, reject, reasons: [..], factors: [{ factor, answer, rating, score, weightage }] }
 * `reject`: a restricted residency / nationality (the form refuses the restricted countries it knows; this is the server's check).
 * `meta` = { id, label } of the matrix version used, kept with the result.
 */
export function assessRisk(v, m = DEFAULT_MATRIX, meta = null) {
  const factors = [];
  const reasons = [];
  let forceHigh = false;
  let reject = false;
  const add = (factor, answer, rating, score, weight) => factors.push({ factor, answer, rating, score, weightage: round(score * weight) });
  const score = (rating) => m.ratingScores[rating] ?? m.ratingScores.High;

  // country risk
  const region = restrictedRegion(v.country, v.city, v.streetAddress, v.buildingName);
  const residency = region ? 'Restricted' : countryRiskIn(m, v.country);
  add('Residency', region ? `${v.country} (${region})` : v.country, residency, m.residency.scores[residency], m.residency.weight);
  const nationality = countryRiskIn(m, v.nationality);
  add('Nationality', v.nationality, nationality, m.nationality.scores[nationality], m.nationality.weight);
  if (residency === 'Restricted') {
    reject = true;
    reasons.push(`Restricted residency${region ? ` (${region})` : ''}: automatic reject`);
  }
  if (nationality === 'Restricted') {
    reject = true;
    reasons.push('Restricted nationality: automatic reject');
  }

  // delivery channel: the application is online
  add('Delivery channel', 'Online', m.delivery.rating, m.delivery.score, m.delivery.weight);

  // sanction risk: politically exposed person
  const pep = v.pepStatus ?? '';
  if (isPep(v)) {
    const local = /local/i.test(pep);
    const row = local ? m.pep.local : m.pep.foreign;
    add('Sanction risk (PEP)', local ? 'Local PEP' : 'Foreign PEP', row.rating, row.score, m.pep.weight);
    if (m.pep.review) reasons.push(`Politically exposed person (${local ? 'local' : 'foreign'}): enhanced due diligence`);
  } else {
    add('Sanction risk (PEP)', pep || 'Not answered', 'Low', 0, m.pep.weight);
  }

  // occupational risk
  const employment = v.employment ?? '';
  if (asksWork(v)) {
    const ind = m.industries[v.industry] ?? { rating: 'High', forceHigh: false, review: true };
    const selfEmployed = employment === 'Self-Employed';
    const level = selfEmployed ? null : (v.employmentLevel ?? '');
    const levelText = level === 'Other' && v.employmentLevelOther ? `Other: ${v.employmentLevelOther}` : level;
    const weight = selfEmployed ? m.occupation.selfEmployedWeight : (m.occupation.levelWeights[level] ?? m.occupation.selfEmployedWeight);
    const industry = v.industry === 'Other' && v.industryOther ? `Other: ${v.industryOther}` : v.industry;
    add('Occupation', `${employment}${levelText ? `, ${levelText}` : ''} · ${industry || '—'}`, ind.rating, score(ind.rating), weight);
    if (ind.forceHigh) {
      forceHigh = true;
      reasons.push(`Industry: ${industry} (automatic override to High risk)`);
    } else if (ind.review) {
      reasons.push(`Industry: ${industry} (manual review)`);
    }
    const job = m.jobTitles[v.occupation];
    if (job?.edd) {
      const title = v.occupation === 'Other' && v.occupationOther ? `Other: ${v.occupationOther}` : v.occupation;
      reasons.push(`Job title "${title}" (High – EDD${job.note ? `: ${job.note}` : ''})`);
    }
  } else if (employment === 'Student') {
    const s = m.occupation.student;
    add('Occupation', 'Student', s.rating, s.score, s.weight);
  } else if (employment === 'Unemployed' || /homemaker/i.test(employment)) {
    const n = m.occupation.noOccupation;
    add('Occupation', employment, n.rating, n.score, n.weight);
    if (n.forceHigh) forceHigh = true;
    if (n.forceHigh || n.review) reasons.push(`Employment status: ${employment}${n.forceHigh ? ' (automatic override to High risk)' : ' (manual review)'}`);
  } else {
    add('Occupation', employment || 'Not answered', 'High', m.ratingScores.High, m.occupation.selfEmployedWeight);
    reasons.push('Employment status not answered');
  }

  // source of income (the source of funds question); students are not asked it, so it is left out of their rating
  if (asksFinancial(v)) {
    const funds = m.sourceOfFunds[v.sourceOfFunds];
    if (funds) {
      const answer = v.sourceOfFunds === 'Other' && v.sourceOfFundsOther ? `Other: ${v.sourceOfFundsOther}` : v.sourceOfFunds;
      add('Source of income', `${answer} (${funds.as})`, funds.rating, score(funds.rating), m.sourceOfFundsWeight);
      if (funds.review) reasons.push(`Source of funds: ${answer} (free text explanation to be reviewed)`);
    } else {
      add('Source of income', 'Not answered', 'High', m.ratingScores.High, m.sourceOfFundsWeight);
      reasons.push('Source of funds not answered');
    }
    if (v.sourceOfWealth === 'Other' && m.rules.reviewSourceOfWealthOther) {
      reasons.push(`Source of wealth: Other${v.sourceOfWealthOther ? `: ${v.sourceOfWealthOther}` : ''} (free text explanation to be reviewed)`);
    }
  }

  // the conflict-of-interest declaration is the one the client may leave unticked
  if (v.declConflict === false && m.rules.reviewConflictUnticked) reasons.push('The client did not confirm the conflict-of-interest declaration');

  const total = round(factors.reduce((n, f) => n + f.weightage, 0));
  const rating = forceHigh || reject ? 'High' : ratingOf(total, m);
  if (rating === 'High' && m.rules.reviewHighTotal && !reasons.some((r) => /override|reject/.test(r))) reasons.push(`High risk (total ${total})`);
  return {
    version: RISK_VERSION,
    matrixVersion: meta ?? { id: null, label: 'Default matrix' },
    score: total,
    rating,
    manualReview: reject || reasons.length > 0,
    reject,
    reasons,
    factors
  };
}

/**
 * The answers assessRisk needs, from a stored application (client_applications row with questionnaire / declarations
 * parsed, as adminData.getApplication returns it). Missing questionnaire → null (submitted before it existed).
 */
export function riskInputs(app) {
  const q = app?.questionnaire;
  if (!q) return null;
  const e = q.educationAndEmployment ?? {};
  const f = q.financialAndInvestmentProfile ?? {};
  const t = q.taxAndPep ?? {};
  const conflict = (Array.isArray(app.declarations) ? app.declarations : []).find((d) => d.key === 'declConflict');
  return {
    country: app.country,
    nationality: app.nationality,
    city: app.city,
    streetAddress: app.streetAddress,
    buildingName: app.buildingName,
    employment: e.employment ?? '',
    industry: e.industry ?? '',
    industryOther: e.industryOther ?? '',
    employmentLevel: e.employmentLevel ?? '',
    employmentLevelOther: e.employmentLevelOther ?? '',
    occupation: e.jobTitle ?? '',
    occupationOther: e.jobTitleOther ?? '',
    sourceOfWealth: f.sourceOfWealth ?? '',
    sourceOfWealthOther: f.sourceOfWealthOther ?? '',
    sourceOfFunds: f.sourceOfFunds ?? '',
    sourceOfFundsOther: f.sourceOfFundsOther ?? '',
    pepStatus: t.pepStatus ?? '',
    declConflict: conflict ? Boolean(conflict.accepted) : undefined
  };
}
