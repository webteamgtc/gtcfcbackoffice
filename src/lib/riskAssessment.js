// Client risk rating: "Risk Rating Matrix" (public/Risk Rating Matrix - Country Risk Matrix*.pdf), computed from the
// application on submit (src/app/actions/application.js) and stored with it. Pure, so it can be tested and reused.
//
// Each factor gives a rating, a score and a weightage (the score × the factor's weight); the total weightage decides the
// rating: Low 0–1.99 · Medium 2–5.99 · High 6+.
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
// occupation list flags "High – EDD" or "Other", an unconfirmed conflict-of-interest declaration, and any High total
// also need a compliance review before the MAX account is opened.
import { countryRisk, restrictedRegion, COUNTRY_RISK_VERSION } from '@/lib/countryRisk';
import { asksFinancial, asksWork, isPep } from '@/lib/application';

export const RISK_VERSION = `GTC Risk Rating Matrix (draft for compliance approval) · ${COUNTRY_RISK_VERSION}`;

const RESIDENCY = { Low: 3, Medium: 6, High: 12, Restricted: 50 };
const NATIONALITY = { Low: 2, Medium: 4, High: 6, Restricted: 50 };
const SCORE = { Low: 3, Medium: 6, High: 12 };

/** Industry → rating (sheet "Occupational Risk"; the same for employed, self-employed and retired). */
export const INDUSTRY_RISK = {
  'Financial Services': 'High',
  'Banking and Insurance': 'Medium',
  'Manufacturing & Construction': 'Medium',
  'Oil, Gas & Energy': 'High',
  'Aviation & Aerospace': 'Medium',
  'Retail & Wholesale Trade': 'Low',
  'Information Technology & Telecom': 'Low',
  'Hospitality, Tourism & Leisure': 'Medium',
  'Media, Entertainment & Marketing': 'Low',
  'Healthcare & Pharmaceuticals': 'Low',
  Education: 'Low',
  Agriculture: 'Low',
  'Legal, Compliance & Professional Advisory': 'High',
  'Auditors & Accounting Services': 'High',
  'Real Estate Brokers & Agents': 'High',
  'Government & Public Sector': 'Low',
  'Corporate Services and Company Set Up': 'High',
  'Precious Metals & Stones (DPMS)': 'High',
  'Defense & Military': 'High',
  'Virtual Assets & Web3': 'High',
  'Holding Companies & Family Office': 'Medium',
  'Diplomatic Missions & Embassies': 'High',
  'Non-Governmental Organizations (NGOs) & Charities': 'High',
  'Casino/Gambling': 'High',
  Other: 'High'
};
/** Industries whose override sends the client to manual review (Financial Services also forces HIGH). */
const INDUSTRY_OVERRIDE = {
  'Financial Services': { high: true, reason: 'Industry: Financial Services (automatic override to High risk)' },
  'Casino/Gambling': { reason: 'Industry: Casinos / gambling (restricted industry)' },
  Other: { reason: 'Industry: Other (free text explanation to be reviewed)' }
};
/** Job titles the "Occupation / role" list flags High – EDD (and Other: free text, manual review). */
export const OCCUPATION_EDD = {
  'Government official / civil servant': 'check PEP status',
  Diplomat: 'check PEP status',
  'Real estate agent / broker': 'DNFBP sector',
  'Dealer in precious metals or stones': 'DNFBP sector',
  Other: 'free text, manual review'
};
/** Employment level → share of the industry score (Executive Management or Board Member 100%, Senior Manager 75%, Other 50%). */
const LEVEL_WEIGHT = { 'Executive Management or Board Member': 0.1, 'Senior Manager': 0.075, Other: 0.05 };
/** Source of funds answer → the matrix's "Source of Income" rows. */
const FUNDS = {
  Salary: { as: 'Salary income', rating: 'Low' },
  'Savings or investments': { as: 'Savings & investments', rating: 'Low' },
  Pension: { as: 'Pensions', rating: 'Medium' },
  'Family income or inheritance': { as: 'Inheritance / gift', rating: 'High' },
  Other: { as: 'Other (free text explanation)', rating: 'High', review: true }
};

const round = (n) => Math.round(n * 1000) / 1000;
export const ratingOf = (total) => (total >= 6 ? 'High' : total >= 2 ? 'Medium' : 'Low');

/**
 * The risk assessment of an application (form values or a client_applications row with the questionnaire answers) →
 * { version, score, rating, manualReview, reject, reasons: [..], factors: [{ factor, answer, rating, score, weightage }] }
 * `reject`: a restricted residency / nationality (the form refuses those already; this is the server's own check).
 */
export function assessRisk(v) {
  const factors = [];
  const reasons = [];
  let forceHigh = false;
  let reject = false;
  const add = (factor, answer, rating, score, weight) => factors.push({ factor, answer, rating, score, weightage: round(score * weight) });

  // country risk
  const region = restrictedRegion(v.country, v.city, v.streetAddress, v.buildingName);
  const residency = region ? 'Restricted' : countryRisk(v.country);
  add('Residency', region ? `${v.country} (${region})` : v.country, residency, RESIDENCY[residency], 0.1);
  const nationality = countryRisk(v.nationality);
  add('Nationality', v.nationality, nationality, NATIONALITY[nationality], 0.1);
  if (residency === 'Restricted') {
    reject = true;
    reasons.push(`Restricted residency${region ? ` (${region})` : ''}: automatic reject`);
  }
  if (nationality === 'Restricted') {
    reject = true;
    reasons.push('Restricted nationality: automatic reject');
  }

  // delivery channel: the application is online
  add('Delivery channel', 'Online', 'Medium', 6, 0.1);

  // sanction risk: politically exposed person
  const pep = v.pepStatus ?? '';
  if (isPep(v)) {
    const local = /local/i.test(pep);
    add('Sanction risk (PEP)', local ? 'Local PEP' : 'Foreign PEP', local ? 'High' : 'Medium', local ? 12 : 6, 0.1);
    reasons.push(`Politically exposed person (${local ? 'local' : 'foreign'}): enhanced due diligence`);
  } else {
    add('Sanction risk (PEP)', pep || 'Not answered', 'Low', 0, 0.1);
  }

  // occupational risk
  const employment = v.employment ?? '';
  if (asksWork(v)) {
    const industryRating = INDUSTRY_RISK[v.industry] ?? 'High';
    const selfEmployed = employment === 'Self-Employed';
    const level = selfEmployed ? null : (v.employmentLevel ?? '');
    const levelText = level === 'Other' && v.employmentLevelOther ? `Other: ${v.employmentLevelOther}` : level;
    const weight = selfEmployed ? 0.1 : (LEVEL_WEIGHT[level] ?? 0.1);
    const industry = v.industry === 'Other' && v.industryOther ? `Other: ${v.industryOther}` : v.industry;
    add('Occupation', `${employment}${levelText ? `, ${levelText}` : ''} · ${industry || '—'}`, industryRating, SCORE[industryRating], weight);
    const o = INDUSTRY_OVERRIDE[v.industry];
    if (o) {
      reasons.push(o.reason);
      if (o.high) forceHigh = true;
    }
    if (OCCUPATION_EDD[v.occupation]) {
      const title = v.occupation === 'Other' && v.occupationOther ? `Other: ${v.occupationOther}` : v.occupation;
      reasons.push(`Job title "${title}" (High – EDD: ${OCCUPATION_EDD[v.occupation]})`);
    }
  } else if (employment === 'Student') {
    add('Occupation', 'Student', 'Medium', 6, 0.1);
  } else if (employment === 'Unemployed' || /homemaker/i.test(employment)) {
    add('Occupation', employment, 'High', 12, 0.1);
    forceHigh = true;
    reasons.push(`Employment status: ${employment} (automatic override to High risk)`);
  } else {
    add('Occupation', employment || 'Not answered', 'High', 12, 0.1);
    reasons.push('Employment status not answered');
  }

  // source of income (the source of funds question); students are not asked it, so it is left out of their rating
  if (asksFinancial(v)) {
    const funds = FUNDS[v.sourceOfFunds];
    if (funds) {
      const answer = v.sourceOfFunds === 'Other' && v.sourceOfFundsOther ? `Other: ${v.sourceOfFundsOther}` : v.sourceOfFunds;
      add('Source of income', `${answer} (${funds.as})`, funds.rating, SCORE[funds.rating], 0.1);
      if (funds.review) reasons.push(`Source of funds: ${answer} (free text explanation to be reviewed)`);
    } else {
      add('Source of income', 'Not answered', 'High', 12, 0.1);
      reasons.push('Source of funds not answered');
    }
    if (v.sourceOfWealth === 'Other') reasons.push(`Source of wealth: Other${v.sourceOfWealthOther ? `: ${v.sourceOfWealthOther}` : ''} (free text explanation to be reviewed)`);
  }

  // the conflict-of-interest declaration is the one the client may leave unticked
  if (v.declConflict === false) reasons.push('The client did not confirm the conflict-of-interest declaration');

  const score = round(factors.reduce((n, f) => n + f.weightage, 0));
  const rating = forceHigh || reject ? 'High' : ratingOf(score);
  if (rating === 'High' && !reasons.some((r) => /override|reject/.test(r))) reasons.push(`High risk (total ${score})`);
  return { version: RISK_VERSION, score, rating, manualReview: reject || reasons.length > 0, reject, reasons, factors };
}
