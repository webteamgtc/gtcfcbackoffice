// Client application (src/app/apply): the KYC journey from "Current KYC Journey in MAX CRM", with exactly the fields of
// the document: sections 2.1–2.5 for every client, plus a "Contact details" step after 2.1 (email, mobile verified with
// a WhatsApp code, and the ID number), plus 2.6–2.8 (company, business licence, corporate agreement) when the
// client picks the Corporate account type in step 1. 2.2–2.3 are hidden (HIDDEN_STEPS): Shufti Pro collects them.
// 2.4 (questionnaire) and the declarations (client classification, appropriateness) come before the agreement, as in
// "Individual Client Onboarding - CAT5 - Final" (public/); the answers feed the risk rating (src/lib/riskAssessment.js).
// The ID photos (front, back) and the proof of address file are uploaded in
// steps 2 and 3 (actions/application.js → uploadApplicationFile, stored in MySQL application_files); the form keeps their file ids.
// Shufti Pro verification runs after submission (src/app/components/ShuftiVerification.jsx).
// Field lists, options and rules shared by the form and the server actions. Pure, so the client form can use it too.
import { countryByCode, isBlockedCountry } from '@/lib/countries';
import { restrictedRegion } from '@/lib/countryRisk';
import { BRAND } from '@/lib/brand';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const LETTERS_RE = /^[\p{L}\p{M}\s'’.-]+$/u;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// corporate steps come last, so an individual's steps are the first six of the list
export const STEPS = [
  { key: 'personal', title: 'Personal Information' },
  { key: 'contact', title: 'Contact Details' }, // email + mobile, verified with a code
  { key: 'residence', title: 'Residential Address' }, // where the client lives (house / flat, building, street, city)
  { key: 'identity', title: 'Identity Information' },
  { key: 'address', title: 'Proof of Address' },
  { key: 'questionnaire', title: 'Questionnaire' },
  { key: 'declarations', title: 'Declarations' }, // declarations, client classification and appropriateness
  { key: 'agreement', title: 'Client Agreement' },
  { key: 'company', title: 'Company Information', corporate: true },
  { key: 'license', title: 'Business License', corporate: true },
  { key: 'corporateAgreement', title: 'Client Agreement (Corporate)', corporate: true }
];
/**
 * Steps not shown because Shufti Pro collects the same thing in its verification after submit (ID document, proof of
 * address). Remove a key to show that step in the form again; its fields and checks are all still here. The
 * questionnaire is asked here (Shufti has none): its answers go to the client_applications columns and on to MAX.
 */
export const HIDDEN_STEPS = ['identity', 'address'];
export const ACCOUNT_TYPES = ['individual', 'corporate'];
/** false = individual accounts only: the "Who is this account for?" screen is not shown (set true to offer company accounts again). */
export const CORPORATE_ENABLED = false;
export const isCorporate = (v) => v?.accountType === 'corporate';
/** The steps this client goes through. */
export const stepsFor = (v) => STEPS.filter((s) => !HIDDEN_STEPS.includes(s.key) && (!s.corporate || isCorporate(v)));
export const showsStep = (v, key) => stepsFor(v).some((s) => s.key === key);

// Sumsub idDocType values, in the order of the KYC document
export const ID_TYPES = ['ID_CARD', 'DRIVERS', 'RESIDENCE_PERMIT', 'PASSPORT'];

/**
 * The questionnaire: "Individual Client Onboarding - CAT5 - Final" (public/, Sheet1 rows 62–97). Industries are the ones
 * scored by the risk matrix (src/lib/riskAssessment.js); job titles are the "Occupation / role" list of the risk matrix.
 */
export const OPTIONS = {
  education: ['Primary School', 'High School', 'Undergraduate', 'Postgraduate', 'Professional Certificate'],
  employment: ['Employed', 'Self-Employed', 'Unemployed', 'Retired', 'Housewife / Homemaker', 'Student'],
  industry: [
    'Financial Services',
    'Banking and Insurance',
    'Manufacturing & Construction',
    'Oil, Gas & Energy',
    'Aviation & Aerospace',
    'Retail & Wholesale Trade',
    'Information Technology & Telecom',
    'Hospitality, Tourism & Leisure',
    'Media, Entertainment & Marketing',
    'Healthcare & Pharmaceuticals',
    'Education',
    'Agriculture',
    'Legal, Compliance & Professional Advisory',
    'Auditors & Accounting Services',
    'Real Estate Brokers & Agents',
    'Government & Public Sector',
    'Corporate Services and Company Set Up',
    'Precious Metals & Stones (DPMS)',
    'Defense & Military',
    'Virtual Assets & Web3',
    'Holding Companies & Family Office',
    'Diplomatic Missions & Embassies',
    'Non-Governmental Organizations (NGOs) & Charities',
    'Casino/Gambling',
    'Other'
  ],
  employmentLevel: ['Executive Management or Board Member', 'Senior Manager', 'Other'],
  // job title ("Occupation / role" list of the risk matrix)
  occupation: [
    'Business owner / company director',
    'Senior executive (C-level, General Manager)',
    'Manager / department head',
    'Professional (lawyer, accountant, doctor, engineer, architect)',
    'Finance professional (trader, analyst, banker, fund manager)',
    'Technical / IT specialist',
    'Administrative / office staff',
    'Sales / marketing',
    'Skilled trade / technician',
    'Teacher / academic',
    'Healthcare worker (nurse, pharmacist, technician)',
    'Government official / civil servant',
    'Military / police officer',
    'Diplomat',
    'Self-employed / freelancer',
    'Real estate agent / broker',
    'Dealer in precious metals or stones',
    'Other'
  ],
  experienceYears: ['0-1 Year', '1-3 Years', '3-5 Years', '5-10 Years', '10+ Years'],
  // USD; the bands of the questionnaire, with the overlap at 500,000–1,000,000 removed
  income: ['Under 25,000', '25,000 to 49,999', '50,000 to 99,999', '100,000 to 499,999', '500,000 to 999,999', '1,000,000 or more'],
  liquidAssets: ['Under 5,000', '5,000 to 24,999', '25,000 to 49,999', '50,000 to 249,999', '250,000 to 499,999', '500,000 to 1,099,999', '1,100,000 or more'],
  initialDeposit: ['Under 10,000', '10,000 to 49,999', '50,000 to 99,999', '100,000 to 499,999', '500,000 to 999,999', '1,000,000 or more'],
  sourceOfWealth: ['Employment income', 'Business income', 'Inheritance', 'Sale of property or assets', 'Investment returns', 'Other'],
  sourceOfFunds: ['Salary', 'Savings or investments', 'Family income or inheritance', 'Pension', 'Other'],
  investmentPurpose: ['Capital growth', 'Income generation', 'Capital preservation', 'Speculation', 'Hedging', 'Other'],
  // years of trading experience
  investmentExperience: ['None', 'Less than 1 year', '1 to 3 years', 'More than 3 years'],
  pepStatus: ['No', 'Yes, a UAE (local) PEP', 'Yes, a foreign PEP'],
  yesNo: ['Yes', 'No'],
  usCitizen: ['Yes', 'No']
};

/** The liquid assets band that makes a client Professional on its own (Client Classification sheet). */
export const PROFESSIONAL_ASSETS = '1,100,000 or more';

/** Employment statuses asked about their work (industry, level, job title, employer, years of experience). The employer is required. */
export const asksWork = (v) => ['Employed', 'Self-Employed', 'Retired'].includes(v?.employment);
/**
 * Students skip the whole "Financial and investment profile" part (income, liquid assets, initial deposit, source of
 * wealth, source of funds). Unemployed and homemakers skip the work questions (only education and employment status are asked), and so do students.
 */
export const asksFinancial = (v) => v?.employment !== 'Student';
export const isPep = (v) => Boolean(v?.pepStatus) && v.pepStatus !== 'No';

/**
 * Client classification (sheet "Client Classificiation"): Professional when the client answered YES to any of expert
 * knowledge, liquid assets of 1,100,000 or more, or work at a regulated financial institution in the last two years.
 */
export function classification(v) {
  const reasons = [
    v.expertKnowledge === 'Yes' && 'Expert knowledge and experience in investment',
    v.liquidAssets === PROFESSIONAL_ASSETS && 'Investible and liquid assets of USD 1,100,000 or more',
    v.regulatedEmployment === 'Yes' && 'Employed by a regulated financial institution in the last two years'
  ].filter(Boolean);
  return { value: reasons.length ? 'Professional' : 'Retail', reasons };
}

/**
 * Appropriateness (sheet "Appropriateness"): appropriate when two of these are YES: independent experience in the
 * products, Postgraduate education, more than 3 years of trading experience.
 */
export function appropriateness(v) {
  const met = [
    v.independentExperience === 'Yes' && 'Independent investment experience in the products',
    v.education === 'Postgraduate' && 'Postgraduate education',
    v.investmentExperience === 'More than 3 years' && 'More than 3 years of trading experience'
  ].filter(Boolean);
  return { appropriate: met.length >= 2, met };
}

export const CLASSIFICATION_TEXT = {
  Professional:
    'I hereby acknowledge that, based on the information provided in this application, GTCFX has assessed and classified me as a Professional Investor. I confirm that the information provided in support of my classification is true, accurate and complete, and undertake to notify GTCFX immediately of any changes that may affect my eligibility for this classification. I acknowledge that GTCFX will notify me if I cease to meet the applicable classification requirements.',
  Retail:
    'I hereby acknowledge that, based on the information provided in this application, GTCFX has assessed and classified me as a Retail Investor. I confirm that the information provided in support of my classification is true, accurate and complete, and undertake to notify GTCFX immediately of any changes that may affect my eligibility for this classification. I acknowledge that GTCFX will notify me if I cease to meet the applicable classification requirements.'
};
export const APPROPRIATENESS_TEXT = {
  appropriate:
    'I hereby acknowledge that, based on the information and responses provided in this application, GTCFX has assessed my knowledge, experience and understanding of the relevant financial products and services and determined that I am considered appropriate to access the products and services offered by the Broker. I acknowledge that this assessment is based on the information provided by me, and undertake to notify GTCFX immediately of any changes to such information that may affect the outcome of my appropriateness assessment.',
  notAppropriate:
    'I hereby acknowledge that, based on the information and responses provided in this application, GTCFX has assessed my knowledge, experience and understanding of the relevant financial products and services and determined that I may not be considered appropriate to access the products and services offered by the Broker. I understand that trading in financial products for which I have been assessed as not appropriate may expose me to risks that I may not fully understand or be adequately equipped to manage, including the risk of losing some or all of my invested capital. I confirm to continue with my application after fully understanding the risk. I acknowledge that this assessment is based on the information provided by me, and undertake to notify GTCFX immediately of any changes to such information that may affect the outcome of my appropriateness assessment.'
};

/**
 * The declarations step (questionnaire Sheet1 rows 101–114), each a checkbox. `optional`: the conflict-of-interest
 * declaration has no tick requirement in the sheet; not confirming it sends the application to compliance review.
 * `classification` / `appropriateness`: their text is the outcome shown above (CLASSIFICATION_TEXT / APPROPRIATENESS_TEXT).
 */
export const DECLARATIONS = [
  { key: 'declTrue', text: 'I confirm that all information provided in this application is true, accurate, and complete to the best of my knowledge and I authorize GTCFX to verify all or any of such information, from whatever sources it considers appropriate.' },
  { key: 'declNotUs', text: 'I hereby declare and confirm that I am not a U.S. Person for the purposes of applicable U.S. laws and regulations, and that all information provided in this regard is true, accurate, and complete.' },
  { key: 'declDocuments', documents: true, text: 'I have read, understood, and agree to be bound by the terms of the following documents' },
  { key: 'declClassification', classification: true },
  { key: 'declAppropriateness', appropriateness: true },
  { key: 'declWebsite', text: 'I have read, understood, and had full access to the GTCFX website.' },
  { key: 'declApproval', text: 'I understand that the final onboarding approval and investment eligibility are determined by the relevant Service Provider independently of GTCFX, and that GTCFX’s introduction does not guarantee acceptance by the relevant Service Provider.' },
  { key: 'declMargin', text: 'I understand the nature and risks of margin trading. I understand that I can incur losses significantly greater than the original amount which I was initially required to deposit to open a margin transaction. I understand that if my losses exceed the funds in my account, I will be required to cover these losses.' },
  { key: 'declServiceProvider', text: 'I understand that all trading or account-related matters must be directed to the relevant Service Provider.' },
  { key: 'declData', text: 'I consent to data sharing, including for credit referencing purposes and that my personal data will be processed in accordance with UAE Federal Law No. 45/2021.' },
  { key: 'declConflict', optional: true, text: 'I hereby declare that I have no actual, potential or perceived conflict of interest with GTCFX, including through affiliation or employment with GTCFX, a regulatory body or financial institution; holding a position as an officer, director or shareholder (10% or more) in a listed or regulated company; or being a current or former Politically Exposed Person (PEP) or affiliated with a PEP, or a Public Official.' },
  { key: 'declConvictions', text: 'I have never been convicted of any offence of money laundering, fraud, bribery or corruption or any other criminal offence or subject to ongoing regulatory or legal action(s).' },
  { key: 'declUnsuitable', text: 'I understand that GTCFX may determine that an introduction or financial product is unsuitable or inappropriate for me and may decline to proceed accordingly. If I choose to proceed following such notification, I acknowledge that GTCFX will record my insistence and proceed on that basis only.' },
  { key: 'declOwnInitiative', text: 'I confirm that I approached GTCFX on my own initiative and of my own free will. GTCFX has not contacted, solicited, marketed or advertised its products or services to me, and does not directly distribute its products or services in my country of residence.' },
  { key: 'declLocalLaws', text: 'I understand that the laws or regulations of my country of residence may restrict or prohibit residents from opening trading accounts with foreign brokers. By proceeding with my application to GTCFX, I confirm that I understand the implications and risks of doing so, and that I am solely responsible for ensuring compliance with the laws and regulations of my country of residence.' }
];

/** The text the client confirmed for one declaration (the outcome-dependent ones use the client's answers). */
export function declarationText(d, v) {
  if (d.classification) return CLASSIFICATION_TEXT[classification(v).value];
  if (d.appropriateness) return APPROPRIATENESS_TEXT[appropriateness(v).appropriate ? 'appropriate' : 'notAppropriate'];
  if (d.documents) return `${d.text}: ${BRAND.legalDocumentsUrl}`; // the page the client was linked to
  return d.text;
}
export const AGREEMENT_TEXT =
  'I confirm that I have carefully read all the terms and conditions of the Risk Acknowledgement And Disclosure, and that the information I have provided is true and accurate. I agree to sign this legally binding contract and accept the associated responsibilities. I understand and agree that this electronic signature is equivalent to a handwritten signature.';

// `…Read`: the client opened that document (src/lib/brand.js gives it a PDF) before signing it
const BOOLEANS = [
  'agreement1', 'agreement2', 'corporateAgreement', 'agreement1Read', 'agreement2Read', 'corporateAgreementRead', ...DECLARATIONS.map((d) => d.key)
];

/** The uploads of the form: field → document type stored with the file (the ID photos use the chosen ID type). */
export const FILE_FIELDS = {
  idFront: { step: 'identity', label: 'front side of your document', side: 'FRONT_SIDE' },
  idBack: { step: 'identity', label: 'back side of your document', side: 'BACK_SIDE' },
  poaFile: { step: 'address', label: 'utility bill or bank statement', docType: 'PROOF_OF_ADDRESS' },
  licenseFile: { step: 'license', label: 'business license', docType: 'BUSINESS_LICENSE' }
};

/** One shareholder (2.6 "Shareholders", optional, repeatable). */
export const EMPTY_SHAREHOLDER = { name: '', passport: '', nationality: '', ratio: '' };
export const MAX_SHAREHOLDERS = 10;
/** A passport has no back side, so its back photo is not asked for. */
export const needsBackSide = (idType) => idType !== 'PASSPORT';

export const EMPTY_APPLICATION = {
  accountType: 'individual', // individual | corporate (corporate adds 2.6–2.8)
  // 2.1 personal information
  firstName: '',
  lastName: '',
  dateOfBirth: '',
  country: '',
  nationality: '',
  partnerCode: '', // from the link (?code, ?ref, …), not shown
  draftId: '', // groups the files uploaded before the application is saved
  // contact details: the mobile is verified with a WhatsApp code (POST /api/send-phone-otp); the e-mail only when it
  // already has an application (the client proves it is theirs and continues with it)
  email: '',
  emailCode: '', // e-mail code (POST /api/otp-smtp)
  emailToken: '', // signed token returned with the e-mail code
  phoneCountry: '', // dialling code of the mobile number, as a country code (starts as the country of residence)
  phone: '', // national number
  phoneCode: '',
  phoneToken: '', // signed token returned with the WhatsApp code (src/lib/otpStore.js), sent back to be checked
  // residential address (the step after contact details)
  flatNumber: '', // house / flat number
  buildingName: '', // house / building name
  streetAddress: '',
  city: '', // city / emirate
  // 2.2 identity information (POI)
  idType: '',
  idFront: '', // uploaded file ids
  idBack: '',
  idFirstName: '',
  idLastName: '',
  idNumber: '',
  // 2.3 proof of address (POA)
  poaFile: '',
  poaCountry: '',
  postalCode: '',
  address: '',
  proofDate: '',
  // 2.4 questionnaire: education & employment (work questions only for employed / self-employed / retired)
  education: '',
  employment: '',
  industry: '',
  industryOther: '',
  employmentLevel: '',
  employmentLevelOther: '', // asked when the level is "Other"
  occupation: '', // job title
  occupationOther: '',
  employer: '',
  experienceYears: '',
  // financial & investment profile
  income: '',
  liquidAssets: '',
  initialDeposit: '',
  sourceOfWealth: '',
  sourceOfWealthOther: '',
  sourceOfFunds: '',
  sourceOfFundsOther: '',
  expertKnowledge: '',
  regulatedEmployment: '',
  investmentPurpose: '',
  investmentPurposeOther: '',
  investmentExperience: '', // years of trading experience
  independentExperience: '',
  // tax & PEP
  usCitizen: '',
  taxResident: '',
  taxCountry: '',
  tin: '',
  pepStatus: '',
  // declarations (DECLARATIONS)
  ...Object.fromEntries(DECLARATIONS.map((d) => [d.key, false])),
  // 2.5 client agreement
  agreement1: false,
  agreement2: false,
  agreement1Read: false,
  agreement2Read: false,
  // 2.6 company information (corporate)
  companyName: '',
  regNumber: '',
  regDate: '',
  regCountry: '',
  regCity: '',
  regPostalCode: '',
  regAddress: '',
  secondaryPhone: '',
  // 2.6 authorised person
  repName: '',
  repPassport: '',
  repNationality: '',
  repRatio: '',
  repAddress: '',
  repEmail: '',
  repPhone: '',
  repOccupation: '',
  shareholders: [], // [{ name, passport, nationality, ratio }]
  // 2.7 business license (corporate)
  licenseCompanyName: '',
  licenseRegNumber: '',
  licenseFile: '',
  // 2.8 client agreement (corporate)
  corporateAgreement: false,
  corporateAgreementRead: false
};

// which step each field belongs to — the form marks a step's fields as touched on "Next"
export const STEP_FIELDS = {
  personal: ['lastName', 'firstName', 'dateOfBirth', 'companyName', 'regDate', 'country', 'nationality'],
  contact: ['email', 'emailCode', 'phoneCountry', 'phone'],
  residence: ['flatNumber', 'buildingName', 'streetAddress', 'city'],
  identity: ['nationality', 'idType', 'idFront', 'idBack', 'idLastName', 'idFirstName', 'idNumber'],
  address: ['poaFile', 'poaCountry', 'postalCode', 'address', 'proofDate'],
  questionnaire: [
    'education', 'employment', 'industry', 'industryOther', 'employmentLevel', 'employmentLevelOther', 'occupation', 'occupationOther', 'employer',
    'experienceYears', 'income', 'liquidAssets', 'initialDeposit', 'sourceOfWealth', 'sourceOfWealthOther', 'sourceOfFunds', 'sourceOfFundsOther',
    'expertKnowledge', 'regulatedEmployment', 'investmentPurpose', 'investmentPurposeOther', 'investmentExperience', 'independentExperience',
    'usCitizen', 'taxResident', 'taxCountry', 'tin', 'pepStatus'
  ],
  declarations: DECLARATIONS.map((d) => d.key),
  agreement: ['agreement1', 'agreement2'],
  company: [
    'regNumber', 'regCountry', 'regCity', 'regPostalCode', 'regAddress', 'secondaryPhone',
    'repName', 'repPassport', 'repNationality', 'repRatio', 'repAddress', 'repEmail', 'repPhone', 'repOccupation', 'shareholders'
  ],
  license: ['licenseCompanyName', 'licenseRegNumber', 'licenseFile'],
  corporateAgreement: ['corporateAgreement']
};

/** Index of the first step that has one of `errors`' fields (-1 when none). */
export const firstStepWithError = (errors) => STEPS.findIndex((s) => STEP_FIELDS[s.key].some((k) => errors[k]));

const LIMITS = { companyName: 150, phoneToken: 2000, emailToken: 2000, flatNumber: 50, buildingName: 150, streetAddress: 300, city: 100, regAddress: 300, repAddress: 300, address: 300, idNumber: 40, postalCode: 20, tin: 40, employer: 120, industryOther: 120, employmentLevelOther: 120, occupationOther: 120, sourceOfWealthOther: 200, sourceOfFundsOther: 200, investmentPurposeOther: 200 };

/** Trimmed copy of the values (from a plain object or FormData). */
export function readApplication(src) {
  const get = (k) => (typeof src?.get === 'function' ? src.get(k) : src?.[k]);
  const out = {};
  for (const k of Object.keys(EMPTY_APPLICATION)) {
    const raw = get(k);
    if (k === 'shareholders') out[k] = readShareholders(raw);
    else if (BOOLEANS.includes(k)) out[k] = raw === true || raw === 'true' || raw === 'on';
    else out[k] = String(raw ?? '').trim().slice(0, LIMITS[k] ?? 160);
  }
  for (const k of ['country', 'nationality', 'phoneCountry', 'poaCountry', 'regCountry', 'repNationality', 'taxCountry']) out[k] = out[k].slice(0, 2).toUpperCase();
  out.email = out.email.toLowerCase();
  out.phone = out.phone.replace(/\D/g, '').replace(/^0+/, ''); // national number without a leading trunk 0
  out.phoneCode = out.phoneCode.replace(/\D/g, '').slice(0, 6);
  out.emailCode = out.emailCode.replace(/\D/g, '').slice(0, 6);
  if (!CORPORATE_ENABLED || !ACCOUNT_TYPES.includes(out.accountType)) out.accountType = 'individual';
  for (const k of ['secondaryPhone', 'repPhone']) out[k] = out[k].replace(/[^\d+\s-]/g, '');
  out.repEmail = out.repEmail.toLowerCase();
  return out;
}

function readShareholders(raw) {
  let list = raw;
  if (typeof list === 'string') {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_SHAREHOLDERS).map((x) => ({
    name: String(x?.name ?? '').trim().slice(0, 120),
    passport: String(x?.passport ?? '').trim().slice(0, 40),
    nationality: String(x?.nationality ?? '').trim().slice(0, 2).toUpperCase(),
    ratio: String(x?.ratio ?? '').trim().slice(0, 6)
  }));
}

const PHONE_RE = /^\+?[\d\s-]{6,20}$/;
const ratioError = (r) => {
  const n = Number(r);
  if (r === '' || !Number.isFinite(n)) return 'Enter the shareholding ratio in %.';
  if (n <= 0 || n > 100) return 'Use a value between 0 and 100.';
};

export function emailError(email) {
  if (!email.trim()) return 'Please enter your email address.';
  if (!EMAIL_RE.test(email.trim())) return 'Please enter a valid email address.';
}

const today = () => new Date().toISOString().slice(0, 10);
function ageOn(dob) {
  const d = new Date(`${dob}T00:00:00Z`);
  const now = new Date();
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

const need = (e, v, k, msg) => {
  if (!v[k]) e[k] = msg;
};
const oneOf = (e, v, k, list, msg) => {
  if (!list.includes(v[k])) e[k] = msg;
};

const READ_FIRST = 'Please open and read the document before signing it.';

/** Message when a residence / nationality / registration country is missing or one we can't accept; undefined when fine. */
const countryError = (code, missing) => {
  if (!countryByCode(code)) return missing;
  if (isBlockedCountry(code)) return `Sorry, we can't accept applications for ${countryByCode(code).name} at the moment.`;
};

/** Field → message for one step's invalid fields. Uploads count as given once the form holds their file id. */
export function validateStep(key, v) {
  const e = {};
  if (key === 'personal') {
    if (isCorporate(v)) {
      // a company has no first / last name or date of birth: it is named and dated by its trade licence
      need(e, v, 'companyName', 'Please enter the company name as it appears on the trade licence.');
      if (!DATE_RE.test(v.regDate)) e.regDate = 'Please enter the date of incorporation.';
      else if (v.regDate > today()) e.regDate = 'The date of incorporation cannot be in the future.';
    } else {
      if (!v.firstName.trim()) e.firstName = 'Please enter your given name.';
      else if (!LETTERS_RE.test(v.firstName.trim())) e.firstName = 'Use letters only.';
      if (!v.lastName.trim()) e.lastName = 'Please enter your surname.';
      else if (!LETTERS_RE.test(v.lastName.trim())) e.lastName = 'Use letters only.';
      if (!DATE_RE.test(v.dateOfBirth)) e.dateOfBirth = 'Please enter your date of birth.';
      else if (v.dateOfBirth > today()) e.dateOfBirth = 'Date of birth cannot be in the future.';
      else if (ageOn(v.dateOfBirth) < 18) e.dateOfBirth = 'You must be at least 18 years old.';
      else if (ageOn(v.dateOfBirth) > 120) e.dateOfBirth = 'Please check your date of birth.';
    }
    { const m = countryError(v.country, 'Please choose your country of residence.'); if (m) e.country = m; }
    { const m = countryError(v.nationality, 'Please choose your nationality.'); if (m) e.nationality = m; }
  }
  if (key === 'contact') {
    const mail = emailError(v.email);
    if (mail) e.email = mail;
    // the e-mail is verified with a 6-digit code (POST /api/otp-smtp); the mobile is collected without a code
    // (the WhatsApp code is switched off: phoneToken / phoneCode are no longer asked for)
    if (!v.emailToken) e.emailCode = 'Send the code to your email first.';
    else if (!/^\d{6}$/.test(v.emailCode)) e.emailCode = v.emailCode ? 'The code has 6 digits.' : 'Enter the 6-digit code we emailed you.';
    if (!countryByCode(v.phoneCountry)) e.phoneCountry = 'Choose the country code.';
    const digits = v.phone.replace(/\D/g, '');
    if (!digits) e.phone = 'Please enter your mobile number.';
    else if (digits.length < 5 || digits.length > 14) e.phone = 'Please enter a valid mobile number.';
  }
  if (key === 'residence') {
    if (!v.flatNumber.trim()) e.flatNumber = 'Please enter your house or flat number.';
    if (!v.buildingName.trim()) e.buildingName = 'Please enter your house or building name.';
    if (!v.streetAddress.trim()) e.streetAddress = 'Please enter your street address.';
    if (!v.city.trim()) e.city = 'Please enter your city or emirate.';
    // sanctioned regions of a country we otherwise accept (risk matrix: restricted residency)
    const region = restrictedRegion(v.country, v.city, v.streetAddress, v.buildingName);
    if (region && !e.city) e.city = `Sorry, we can't accept applications from residents of ${region}.`;
  }
  if (key === 'identity') {
    { const m = countryError(v.nationality, 'Please choose your nationality.'); if (m) e.nationality = m; }
    oneOf(e, v, 'idType', ID_TYPES, 'Please choose your identification document.');
    if (!v.idFront) e.idFront = 'Please upload a photo of the front side.';
    if (needsBackSide(v.idType) && !v.idBack) e.idBack = 'Please upload a photo of the back side.';
    if (!v.idLastName.trim()) e.idLastName = 'Enter the surname as shown on the document.';
    else if (!LETTERS_RE.test(v.idLastName.trim())) e.idLastName = 'Use letters only.';
    if (!v.idFirstName.trim()) e.idFirstName = 'Enter the given name as shown on the document.';
    else if (!LETTERS_RE.test(v.idFirstName.trim())) e.idFirstName = 'Use letters only.';
    if (!v.idNumber.trim()) e.idNumber = 'Please enter the document number.';
    else if (!/^[A-Za-z0-9 -]{3,40}$/.test(v.idNumber.trim())) e.idNumber = 'Use letters, numbers and dashes only.';
  }
  if (key === 'address') {
    if (!v.poaFile) e.poaFile = 'Please upload a recent utility bill or bank statement.';
    { const m = countryError(v.poaCountry, 'Please choose your country of residence.'); if (m) e.poaCountry = m; }
    if (!v.postalCode.trim()) e.postalCode = 'Please enter your postal code.';
    else if (!/^[A-Za-z0-9 -]{2,20}$/.test(v.postalCode.trim())) e.postalCode = 'Please enter a valid postal code.';
    if (v.address.trim().length < 10) e.address = 'Please enter your full address (building, street, city).';
    if (v.proofDate && (!DATE_RE.test(v.proofDate) || v.proofDate > today())) e.proofDate = 'The date cannot be in the future.';
  }
  if (key === 'questionnaire') {
    const yesNo = (k, msg) => oneOf(e, v, k, OPTIONS.yesNo, msg);
    oneOf(e, v, 'education', OPTIONS.education, 'Please choose your educational level.');
    oneOf(e, v, 'employment', OPTIONS.employment, 'Please choose your employment status.');
    if (asksWork(v)) {
      oneOf(e, v, 'industry', OPTIONS.industry, 'Please choose your industry.');
      if (v.industry === 'Other') need(e, v, 'industryOther', 'Please describe your industry.');
      oneOf(e, v, 'employmentLevel', OPTIONS.employmentLevel, 'Please choose your employment level.');
      if (v.employmentLevel === 'Other') need(e, v, 'employmentLevelOther', 'Please describe your employment level.');
      oneOf(e, v, 'occupation', OPTIONS.occupation, 'Please choose your job title.');
      if (v.occupation === 'Other') need(e, v, 'occupationOther', 'Please enter your job title.');
      need(e, v, 'employer', v.employment === 'Self-Employed' ? 'Please enter the name of your business.' : 'Please enter the name of your employer.');
      oneOf(e, v, 'experienceYears', OPTIONS.experienceYears, 'Please choose your years of working experience.');
    }
    // students skip this whole part
    if (asksFinancial(v)) {
      oneOf(e, v, 'income', OPTIONS.income, 'Please choose your estimated annual income.');
      oneOf(e, v, 'liquidAssets', OPTIONS.liquidAssets, 'Please choose your investible and liquid assets.');
      oneOf(e, v, 'initialDeposit', OPTIONS.initialDeposit, 'Please choose your initial deposit range.');
      oneOf(e, v, 'sourceOfWealth', OPTIONS.sourceOfWealth, 'Please choose the source of your wealth.');
      if (v.sourceOfWealth === 'Other') need(e, v, 'sourceOfWealthOther', 'Please specify the source of your wealth.');
      oneOf(e, v, 'sourceOfFunds', OPTIONS.sourceOfFunds, 'Please choose the source of your funds.');
      if (v.sourceOfFunds === 'Other') need(e, v, 'sourceOfFundsOther', 'Please specify the source of your funds.');
    }
    yesNo('expertKnowledge', 'Please answer this question.');
    yesNo('regulatedEmployment', 'Please answer this question.');
    oneOf(e, v, 'investmentPurpose', OPTIONS.investmentPurpose, 'Please choose the purpose of your investment.');
    if (v.investmentPurpose === 'Other') need(e, v, 'investmentPurposeOther', 'Please specify the purpose of your investment.');
    oneOf(e, v, 'investmentExperience', OPTIONS.investmentExperience, 'Please choose your years of trading experience.');
    yesNo('independentExperience', 'Please answer this question.');
    yesNo('usCitizen', 'Please tell us whether you are a US citizen or US tax resident.');
    // the declarations say the client is not a U.S. Person, and the United States is not served
    if (v.usCitizen === 'Yes') e.usCitizen = "Sorry, we can't accept applications from US citizens or US tax residents.";
    yesNo('taxResident', 'Please tell us whether you are a tax resident of any country.');
    if (v.taxResident === 'Yes') {
      const m = countryError(v.taxCountry, 'Please choose your country of tax residence.');
      if (m) e.taxCountry = m;
    }
    oneOf(e, v, 'pepStatus', OPTIONS.pepStatus, 'Please tell us whether you are a Politically Exposed Person.');
  }
  if (key === 'declarations') {
    for (const d of DECLARATIONS) if (!d.optional && !v[d.key]) e[d.key] = 'Please confirm this declaration to continue.';
  }
  if (key === 'agreement') {
    if (!v.agreement1) e.agreement1 = 'Please confirm to sign the agreement.';
    else if (BRAND.agreements[0]?.url && !v.agreement1Read) e.agreement1 = READ_FIRST;
    if (!v.agreement2) e.agreement2 = 'Please confirm to sign the agreement.';
    else if (BRAND.agreements[1]?.url && !v.agreement2Read) e.agreement2 = READ_FIRST;
  }
  if (key === 'company') {
    // the company name and the date of incorporation are asked on the first two screens
    need(e, v, 'regNumber', 'Please enter the registration number.');
    { const m = countryError(v.regCountry, 'Please choose the registration country.'); if (m) e.regCountry = m; }
    need(e, v, 'regCity', 'Please enter the registration city.');
    if (!v.regPostalCode.trim()) e.regPostalCode = 'Please enter the postal code.';
    else if (!/^[A-Za-z0-9 -]{2,20}$/.test(v.regPostalCode.trim())) e.regPostalCode = 'Please enter a valid postal code.';
    if (v.regAddress.trim().length < 10) e.regAddress = 'Please enter the full registration address.';
    if (v.secondaryPhone && !PHONE_RE.test(v.secondaryPhone)) e.secondaryPhone = 'Please enter a valid phone number.';
    if (!v.repName.trim()) e.repName = 'Please enter the name.';
    else if (!LETTERS_RE.test(v.repName.trim())) e.repName = 'Use letters only.';
    if (!/^[A-Za-z0-9 -]{3,40}$/.test(v.repPassport.trim())) e.repPassport = 'Please enter the passport number.';
    { const m = countryError(v.repNationality, 'Please choose the nationality.'); if (m) e.repNationality = m; }
    const ratio = ratioError(v.repRatio);
    if (ratio) e.repRatio = ratio;
    if (v.repAddress.trim().length < 10) e.repAddress = 'Please enter the full residential address.';
    const mail = emailError(v.repEmail);
    if (mail) e.repEmail = mail;
    if (!v.repPhone) e.repPhone = 'Please enter the phone number.';
    else if (!PHONE_RE.test(v.repPhone)) e.repPhone = 'Please enter a valid phone number.';
    need(e, v, 'repOccupation', 'Please enter the occupation.');
    const bad = (v.shareholders ?? []).some((x) => !x.name || !x.passport || countryError(x.nationality, 'x') || ratioError(x.ratio));
    if (bad) e.shareholders = 'Complete every shareholder (name, passport, nationality and ratio) or remove it.';
    else {
      const total = Number(v.repRatio || 0) + (v.shareholders ?? []).reduce((n, x) => n + Number(x.ratio || 0), 0);
      if (total > 100) e.shareholders = 'The shareholding ratios add up to more than 100%.';
    }
  }
  if (key === 'license') {
    need(e, v, 'licenseCompanyName', 'Please enter the company name.');
    need(e, v, 'licenseRegNumber', 'Please enter the registration number.');
    if (!v.licenseFile) e.licenseFile = 'Please upload the business license.';
  }
  if (key === 'corporateAgreement') {
    if (!v.corporateAgreement) e.corporateAgreement = 'Please confirm to sign the agreement.';
    else if (BRAND.corporateAgreement?.url && !v.corporateAgreementRead) e.corporateAgreement = READ_FIRST;
  }
  return e;
}

/** Errors of every step this client goes through (corporate steps only for a corporate client). */
export function validateAll(v) {
  return Object.assign({}, ...stepsFor(v).map((s) => validateStep(s.key, v)));
}

/** The phone number in international form, e.g. "+971 501234567". */
export function fullPhone(countryCode, phone) {
  const dial = countryByCode(countryCode)?.dial;
  return dial ? `+${dial} ${phone.replace(/\D/g, '')}` : phone;
}

/** The mobile number as WhatsApp / E.164 wants it, e.g. "+971501234567" (empty when the country code is unknown). */
export function e164(countryCode, phone) {
  const dial = countryByCode(countryCode)?.dial;
  return dial ? `+${dial}${String(phone ?? '').replace(/\D/g, '').replace(/^0+/, '')}` : '';
}
