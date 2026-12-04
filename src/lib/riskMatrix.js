// The risk rating matrix as data, so compliance can change it from the back office (Risk matrix page) without a code
// change. DEFAULT_MATRIX is the "Risk Rating Matrix" (public/Risk Rating Matrix - Country Risk Matrix*.pdf) as first
// implemented; a version saved in the back office (table risk_matrix, src/lib/riskMatrixStore.js) replaces it.
// Pure (no server code), so the editor and the tests can use it too.
//
// The questionnaire's answers (industries, job titles, sources of funds) are fixed by the form (src/lib/application.js):
// the matrix scores them, it does not add new answers to the form.
import { COUNTRY_LISTS } from '@/lib/countryRisk';
import { OPTIONS } from '@/lib/application';

export const RATINGS = ['Low', 'Medium', 'High'];
export const COUNTRY_RATINGS = ['Low', 'Medium', 'High', 'Restricted'];

const INDUSTRY_DEFAULTS = {
  'Financial Services': { rating: 'High', forceHigh: true, review: true },
  'Banking and Insurance': { rating: 'Medium' },
  'Manufacturing & Construction': { rating: 'Medium' },
  'Oil, Gas & Energy': { rating: 'High' },
  'Aviation & Aerospace': { rating: 'Medium' },
  'Retail & Wholesale Trade': { rating: 'Low' },
  'Information Technology & Telecom': { rating: 'Low' },
  'Hospitality, Tourism & Leisure': { rating: 'Medium' },
  'Media, Entertainment & Marketing': { rating: 'Low' },
  'Healthcare & Pharmaceuticals': { rating: 'Low' },
  Education: { rating: 'Low' },
  Agriculture: { rating: 'Low' },
  'Legal, Compliance & Professional Advisory': { rating: 'High' },
  'Auditors & Accounting Services': { rating: 'High' },
  'Real Estate Brokers & Agents': { rating: 'High' },
  'Government & Public Sector': { rating: 'Low' },
  'Corporate Services and Company Set Up': { rating: 'High' },
  'Precious Metals & Stones (DPMS)': { rating: 'High' },
  'Defense & Military': { rating: 'High' },
  'Virtual Assets & Web3': { rating: 'High' },
  'Holding Companies & Family Office': { rating: 'Medium' },
  'Diplomatic Missions & Embassies': { rating: 'High' },
  'Non-Governmental Organizations (NGOs) & Charities': { rating: 'High' },
  'Casino/Gambling': { rating: 'High', review: true },
  Other: { rating: 'High', review: true }
};
const JOB_EDD = {
  'Government official / civil servant': 'check PEP status',
  Diplomat: 'check PEP status',
  'Real estate agent / broker': 'DNFBP sector',
  'Dealer in precious metals or stones': 'DNFBP sector',
  Other: 'free text, manual review'
};
const FUNDS_DEFAULTS = {
  Salary: { as: 'Salary income', rating: 'Low' },
  'Savings or investments': { as: 'Savings & investments', rating: 'Low' },
  Pension: { as: 'Pensions', rating: 'Medium' },
  'Family income or inheritance': { as: 'Inheritance / gift', rating: 'High' },
  Other: { as: 'Other (free text explanation)', rating: 'High', review: true }
};

export const DEFAULT_MATRIX = {
  // total weightage → rating: Low below `medium`, Medium below `high`, High from `high`
  thresholds: { medium: 2, high: 6 },
  residency: { weight: 0.1, scores: { Low: 3, Medium: 6, High: 12, Restricted: 50 } },
  nationality: { weight: 0.1, scores: { Low: 2, Medium: 4, High: 6, Restricted: 50 } },
  // score of a Low / Medium / High industry or source of income
  ratingScores: { Low: 3, Medium: 6, High: 12 },
  delivery: { weight: 0.1, rating: 'Medium', score: 6 },
  pep: { weight: 0.1, local: { rating: 'High', score: 12 }, foreign: { rating: 'Medium', score: 6 }, review: true },
  occupation: {
    // employed / retired: industry score × the weight of the employment level; self-employed: × selfEmployedWeight
    levelWeights: { 'Executive Management or Board Member': 0.1, 'Senior Manager': 0.075, Other: 0.05 },
    selfEmployedWeight: 0.1,
    student: { rating: 'Medium', score: 6, weight: 0.1 },
    // unemployed and homemakers
    noOccupation: { rating: 'High', score: 12, weight: 0.1, forceHigh: true, review: true }
  },
  sourceOfFundsWeight: 0.1,
  industries: Object.fromEntries(OPTIONS.industry.map((i) => [i, { rating: 'High', forceHigh: false, review: false, ...INDUSTRY_DEFAULTS[i] }])),
  jobTitles: Object.fromEntries(OPTIONS.occupation.map((j) => [j, { edd: Boolean(JOB_EDD[j]), note: JOB_EDD[j] ?? '' }])),
  sourceOfFunds: Object.fromEntries(OPTIONS.sourceOfFunds.map((f) => [f, { review: false, ...FUNDS_DEFAULTS[f] }])),
  countries: Object.fromEntries(Object.entries(COUNTRY_LISTS).flatMap(([rating, codes]) => codes.map((c) => [c, rating]))),
  // reviews we added on top of the matrix's own overrides
  rules: { reviewHighTotal: true, reviewConflictUnticked: true, reviewSourceOfWealthOther: true, unknownCountry: 'High' }
};

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

/**
 * A matrix from the editor or the database, checked and completed with the defaults → { matrix, errors: [..] }.
 * Unknown keys are dropped; every number must be a number in its range; ratings must be one of the allowed ones.
 */
export function normalizeMatrix(input) {
  const errors = [];
  const src = isObj(input) ? input : {};
  const num = (v, def, label, min, max) => {
    if (v === undefined || v === null || v === '') return def;
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max) {
      errors.push(`${label} must be a number from ${min} to ${max}.`);
      return def;
    }
    return Math.round(n * 10000) / 10000;
  };
  const rating = (v, def, label, list = RATINGS) => {
    if (v === undefined || v === null || v === '') return def;
    if (!list.includes(v)) {
      errors.push(`${label} must be one of ${list.join(', ')}.`);
      return def;
    }
    return v;
  };
  const bool = (v, def) => (typeof v === 'boolean' ? v : def);
  const text = (v, def, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : def);
  const D = DEFAULT_MATRIX;
  const s = (k) => (isObj(src[k]) ? src[k] : {});

  const thresholds = { medium: num(s('thresholds').medium, D.thresholds.medium, 'Medium threshold', 0, 1000), high: num(s('thresholds').high, D.thresholds.high, 'High threshold', 0, 1000) };
  if (thresholds.medium >= thresholds.high) errors.push('The Medium threshold must be lower than the High threshold.');

  const countryFactor = (key, label) => {
    const f = s(key);
    const scores = isObj(f.scores) ? f.scores : {};
    return {
      weight: num(f.weight, D[key].weight, `${label} weight`, 0, 10),
      scores: Object.fromEntries(COUNTRY_RATINGS.map((r) => [r, num(scores[r], D[key].scores[r], `${label} score (${r})`, 0, 1000)]))
    };
  };
  const rs = s('ratingScores');
  const pep = s('pep');
  const occ = s('occupation');
  const lw = isObj(occ.levelWeights) ? occ.levelWeights : {};
  const scoreRow = (row, def, label) => {
    const r = isObj(row) ? row : {};
    return { rating: rating(r.rating, def.rating, `${label} rating`), score: num(r.score, def.score, `${label} score`, 0, 1000) };
  };
  const delivery = s('delivery');

  const industries = {};
  for (const [name, def] of Object.entries(D.industries)) {
    const r = isObj(src.industries?.[name]) ? src.industries[name] : {};
    industries[name] = { rating: rating(r.rating, def.rating, `Industry "${name}"`), forceHigh: bool(r.forceHigh, def.forceHigh), review: bool(r.review, def.review) };
  }
  const jobTitles = {};
  for (const [name, def] of Object.entries(D.jobTitles)) {
    const r = isObj(src.jobTitles?.[name]) ? src.jobTitles[name] : {};
    jobTitles[name] = { edd: bool(r.edd, def.edd), note: text(r.note, def.note) };
  }
  const sourceOfFunds = {};
  for (const [name, def] of Object.entries(D.sourceOfFunds)) {
    const r = isObj(src.sourceOfFunds?.[name]) ? src.sourceOfFunds[name] : {};
    sourceOfFunds[name] = { as: text(r.as, def.as, 100) || def.as, rating: rating(r.rating, def.rating, `Source of funds "${name}"`), review: bool(r.review, def.review) };
  }
  const countries = {};
  const srcCountries = isObj(src.countries) ? src.countries : {};
  for (const [code, def] of Object.entries(D.countries)) countries[code] = rating(srcCountries[code], def, `Country ${code}`, COUNTRY_RATINGS);
  const rules = s('rules');

  const matrix = {
    thresholds,
    residency: countryFactor('residency', 'Residency'),
    nationality: countryFactor('nationality', 'Nationality'),
    ratingScores: Object.fromEntries(RATINGS.map((r) => [r, num(rs[r], D.ratingScores[r], `${r} score`, 0, 1000)])),
    delivery: { weight: num(delivery.weight, D.delivery.weight, 'Delivery channel weight', 0, 10), ...scoreRow(delivery, D.delivery, 'Delivery channel') },
    pep: {
      weight: num(pep.weight, D.pep.weight, 'PEP weight', 0, 10),
      local: scoreRow(pep.local, D.pep.local, 'Local PEP'),
      foreign: scoreRow(pep.foreign, D.pep.foreign, 'Foreign PEP'),
      review: bool(pep.review, D.pep.review)
    },
    occupation: {
      levelWeights: Object.fromEntries(Object.entries(D.occupation.levelWeights).map(([k, d]) => [k, num(lw[k], d, `Weight of "${k}"`, 0, 10)])),
      selfEmployedWeight: num(occ.selfEmployedWeight, D.occupation.selfEmployedWeight, 'Self-employed weight', 0, 10),
      student: { ...scoreRow(occ.student, D.occupation.student, 'Student'), weight: num(occ.student?.weight, D.occupation.student.weight, 'Student weight', 0, 10) },
      noOccupation: {
        ...scoreRow(occ.noOccupation, D.occupation.noOccupation, 'Unemployed / homemaker'),
        weight: num(occ.noOccupation?.weight, D.occupation.noOccupation.weight, 'Unemployed / homemaker weight', 0, 10),
        forceHigh: bool(occ.noOccupation?.forceHigh, D.occupation.noOccupation.forceHigh),
        review: bool(occ.noOccupation?.review, D.occupation.noOccupation.review)
      }
    },
    sourceOfFundsWeight: num(src.sourceOfFundsWeight, D.sourceOfFundsWeight, 'Source of income weight', 0, 10),
    industries,
    jobTitles,
    sourceOfFunds,
    countries,
    rules: {
      reviewHighTotal: bool(rules.reviewHighTotal, D.rules.reviewHighTotal),
      reviewConflictUnticked: bool(rules.reviewConflictUnticked, D.rules.reviewConflictUnticked),
      reviewSourceOfWealthOther: bool(rules.reviewSourceOfWealthOther, D.rules.reviewSourceOfWealthOther),
      unknownCountry: rating(rules.unknownCountry, D.rules.unknownCountry, 'Unknown country rating', COUNTRY_RATINGS)
    }
  };
  return { matrix, errors };
}

/** Every value that differs between two matrices → [{ path: 'industries.Education.rating', from, to }] (for the activity log). */
export function matrixChanges(before, after, path = '', out = []) {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const k of keys) {
    const a = before?.[k];
    const b = after?.[k];
    const p = path ? `${path}.${k}` : k;
    if (isObj(a) || isObj(b)) matrixChanges(isObj(a) ? a : {}, isObj(b) ? b : {}, p, out);
    else if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path: p, from: a ?? null, to: b ?? null });
  }
  return out;
}
