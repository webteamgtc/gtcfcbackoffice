'use client';

/**
 * One part of the questionnaire (application step "Questionnaire"), asked one question at a time.
 * Presentation only: the fields, options, branching and checks are the form's own (src/lib/application.js: OPTIONS,
 * asksWork, asksPreviousEmployment, validateStep); this component just shows them as a guided flow:
 *   · big answer cards that move on by themselves once picked (number keys pick, Enter continues);
 *   · a searchable list for the long lists (industry, job title), a country picker, a free-text box for "Other";
 *   · questions that don't apply are skipped, exactly as the form's rules say;
 *   · an answer the form refuses (a US person) says so at once and stops the client there;
 *   · Back on the first question goes to the previous screen; Continue on the last one runs the form's own "Next".
 * The parent keeps the values (`values`, `onChange(key, value)`); nothing else changes in the application.
 * Styles: .qn-* in src/app/apply/apply.css.
 */
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import CountrySelect from './CountrySelect';
import { SELECTABLE_COUNTRIES } from '@/lib/countries';
import { OPTIONS, asksFinancial, asksPreviousEmployment, asksWork, validateStep } from '@/lib/application';
import { AlertIcon, ArrowRightIcon, CheckIcon, XIcon } from './icons';
import { countryByCode } from '@/lib/countries';

const retired = (v) => v.employment === 'Retired';

/**
 * The questions of each part, in the order of "Individual Client Onboarding - CAT5 - Final". `id` is the form field;
 * `when` uses the form's own rules; `other`: the field asked when "Other" is picked; `optional`: may stay empty.
 */
export const FLOW = {
  work: [
    { id: 'education', type: 'choice', cols: 2, title: 'What is your highest level of education?', options: OPTIONS.education },
    { id: 'employment', type: 'choice', cols: 2, title: 'What is your employment status?', options: OPTIONS.employment },
    {
      id: 'industry', type: 'list', when: asksWork, other: 'industryOther', otherTitle: 'Please specify your industry',
      title: (v) => (retired(v) ? 'Which industry did you work in before you retired?' : 'Which industry do you work in?'), options: OPTIONS.industry
    },
    { id: 'employmentLevel', type: 'choice', when: asksWork, other: 'employmentLevelOther', otherTitle: 'Please specify your employment level', title: (v) => (retired(v) ? 'What was your level before you retired?' : 'What is your employment level?'), options: OPTIONS.employmentLevel },
    {
      id: 'occupation', type: 'list', when: asksWork, other: 'occupationOther', otherTitle: 'Please specify your job title',
      title: (v) => (retired(v) ? 'What was your job title?' : 'Which best describes your job title?'), options: OPTIONS.occupation
    },
    {
      id: 'employer', type: 'text', when: asksWork, optional: true, placeholder: 'Employer or business name',
      title: (v) => (v.employment === 'Self-Employed' ? 'What is the name of your business?' : retired(v) ? 'Who was your last employer?' : 'Who is your employer?')
    },
    { id: 'previousEmployment', type: 'text', when: asksPreviousEmployment, optional: true, placeholder: 'Previous employer or role', title: 'What was your previous employment?', help: 'Your previous employer and role, if any.' },
    { id: 'experienceYears', type: 'choice', cols: 3, when: asksWork, title: 'How many years of working experience do you have?', options: OPTIONS.experienceYears }
  ],
  financial: [
    { id: 'income', type: 'choice', cols: 2, when: asksFinancial, title: 'What is your estimated annual income?', help: 'In US dollars.', options: OPTIONS.income },
    {
      id: 'liquidAssets', type: 'choice', cols: 2, when: asksFinancial, title: 'What are your investible and liquid assets?', options: OPTIONS.liquidAssets,
      help: 'In US dollars. Real estate (excluding your primary residence), financial assets and investments, cash savings and other assets of value.'
    },
    { id: 'initialDeposit', type: 'choice', cols: 2, when: asksFinancial, title: 'How much do you plan to deposit at the start?', help: 'Your initial deposit range, in US dollars.', options: OPTIONS.initialDeposit },
    { id: 'sourceOfWealth', type: 'choice', cols: 2, when: asksFinancial, title: 'How did you build your wealth?', help: 'Your source of wealth.', options: OPTIONS.sourceOfWealth, other: 'sourceOfWealthOther', otherTitle: 'Please specify the source of your wealth' },
    { id: 'sourceOfFunds', type: 'choice', cols: 2, when: asksFinancial, title: 'Where will the money you invest come from?', help: 'Your source of funds.', options: OPTIONS.sourceOfFunds, other: 'sourceOfFundsOther', otherTitle: 'Please specify the source of your funds' }
  ],
  experience: [
    { id: 'expertKnowledge', type: 'yesno', title: 'Do you have expert knowledge and experience in investment and the associated risk?', options: OPTIONS.yesNo },
    { id: 'regulatedEmployment', type: 'yesno', title: 'Have you been employed by a regulated financial institution within the last two years?', options: OPTIONS.yesNo },
    { id: 'investmentPurpose', type: 'choice', cols: 2, title: 'What is the purpose of your investment?', options: OPTIONS.investmentPurpose, other: 'investmentPurposeOther', otherTitle: 'Please specify the purpose' },
    { id: 'investmentExperience', type: 'choice', cols: 2, title: 'How many years of trading experience do you have?', options: OPTIONS.investmentExperience },
    {
      id: 'independentExperience', type: 'yesno', title: 'Do you have independent investment experience in these products?', options: OPTIONS.yesNo,
      help: 'Rolling spot FX and CFDs, including forex, metals, commodities, shares, indices, ETFs and futures.'
    }
  ],
  tax: [
    { id: 'usCitizen', type: 'yesno', title: 'Are you a citizen of the US or a US tax resident?', options: OPTIONS.yesNo, stop: 'Yes' },
    { id: 'taxResident', type: 'yesno', title: 'Are you a tax resident of any country?', help: 'Answer Yes if a country treats you as resident for tax purposes.', options: OPTIONS.yesNo },
    { id: 'taxCountry', type: 'country', when: (v) => v.taxResident === 'Yes', title: 'Which country are you a tax resident of?' },
    { id: 'tin', type: 'text', when: (v) => v.taxResident === 'Yes', optional: true, placeholder: 'TIN', title: 'What is your Tax Identification Number (TIN)?', help: 'Leave it empty if your country does not issue one.' },
    {
      id: 'pepStatus', type: 'choice', title: 'Are you a Politically Exposed Person (PEP)?', options: OPTIONS.pepStatus,
      help: 'Someone who is or has been entrusted with a prominent public function (head of state, minister, senior official, judge, military officer, executive of a state-owned company), or their close family member or associate.'
    }
  ]
};

// every question with an "Other" option must open a text box for it (`other`): flagged while developing
if (process.env.NODE_ENV !== 'production') {
  for (const [part, questions] of Object.entries(FLOW))
    for (const q of questions) if (q.options?.includes('Other') && !q.other) console.error(`[questionnaire] "${q.id}" (${part}) has an "Other" option but no text field`);
}

const ADVANCE_MS = 340; // a picked card shows its tick before the next question slides in
const SPRING = { type: 'spring', stiffness: 420, damping: 34 };
const SLIDE = {
  enter: (d) => ({ opacity: 0, x: d > 0 ? 40 : -40 }),
  center: { opacity: 1, x: 0 },
  exit: (d) => ({ opacity: 0, x: d > 0 ? -40 : 40 })
};
const titleOf = (q, v) => (typeof q.title === 'function' ? q.title(v) : q.title);
const shownIn = (part, v) => FLOW[part].filter((q) => !q.when || q.when(v));

function OptionCard({ label, index, selected, onPick, yesNo }) {
  return (
    <button type="button" role="radio" aria-checked={selected} className={`qn-option${selected ? ' is-on' : ''}${yesNo ? ' is-big' : ''}`} onClick={onPick}>
      {selected && <motion.span layoutId="qn-glow" className="qn-option-glow" transition={SPRING} aria-hidden="true" />}
      {yesNo ? (
        <span className="qn-option-icon">{label === 'Yes' ? <CheckIcon /> : <XIcon />}</span>
      ) : (
        index < 9 && (
          <kbd className="qn-key" aria-hidden="true">
            {index + 1}
          </kbd>
        )
      )}
      <span className="qn-option-text">
        <strong>{label}</strong>
      </span>
      <span className="qn-tick" aria-hidden="true">
        <CheckIcon />
      </span>
    </button>
  );
}

/**
 * `part`: work | financial | experience | tax · `values`, `onChange(key, value)`: the form's values
 * `serverErrors`: field → message from the last submit · `fromEnd`: open on the last question (coming back)
 * `onBack`, `onDone`: leave this part · `onProgress(0–1)`: how far through this part
 */
export default function QuestionFlow({ part, values, onChange, serverErrors = {}, fromEnd, onBack, onDone, onProgress }) {
  const list = shownIn(part, values);
  const errors = validateStep('questionnaire', values);
  const errorOf = (q) => serverErrors[q.id] ?? errors[q.id] ?? (q.other && values[q.id] === 'Other' ? serverErrors[q.other] ?? errors[q.other] : undefined);

  // first question: the one the server complained about, else the last one when coming back, else the first
  const [at, setAt] = useState(() => list.find((q) => serverErrors[q.id] || (q.other && serverErrors[q.other]))?.id ?? (fromEnd ? list.at(-1).id : list[0].id));
  const [dir, setDir] = useState(1);
  const [showError, setShowError] = useState(false);
  const [shake, setShake] = useState(0);
  const [filter, setFilter] = useState('');
  const timer = useRef(null);
  const rootRef = useRef(null);
  const moved = useRef(false);

  let index = list.findIndex((q) => q.id === at);
  if (index < 0) index = 0; // the question was hidden by a changed answer
  const q = list[index];
  // the count assumes the longer path until employment is answered, so it doesn't jump around
  const expected = part === 'work' && !values.employment ? FLOW.work.length : list.length;

  useEffect(() => {
    onProgress?.(index / Math.max(expected, 1));
  }, [index, expected, onProgress]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    setShowError(false);
    setFilter('');
  }, [at]);

  const goTo = (id, d) => {
    clearTimeout(timer.current);
    moved.current = true;
    setDir(d);
    setAt(id);
  };
  const nextAfter = (id, v) => {
    const shown = shownIn(part, v);
    return shown[shown.findIndex((x) => x.id === id) + 1]?.id ?? null;
  };
  // leaving the part: the form's own "Next" runs with the latest values (a timer may call this a moment after a tap), and
  // an unanswered question of this part opens again instead of the whole part starting over
  const latest = useRef({ values, onDone });
  latest.current = { values, onDone };
  const finish = () => {
    const v = latest.current.values;
    const e = validateStep('questionnaire', v);
    const open = shownIn(part, v).find((x) => e[x.id] || (x.other && v[x.id] === 'Other' && e[x.other]));
    if (open) {
      goTo(open.id, -1);
      setShowError(true);
      return;
    }
    latest.current.onDone();
  };
  const forward = (v = values) => {
    if (errorOf(q) && !(q.optional && !values[q.id])) {
      setShowError(true);
      setShake((n) => n + 1);
      return;
    }
    const next = nextAfter(q.id, v);
    if (next) goTo(next, 1);
    else finish();
  };
  const back = () => (index === 0 ? onBack() : goTo(list[index - 1].id, -1));

  // a quick second tap can land on the card that is sliding out: only the question on screen takes answers
  const atRef = useRef(at);
  atRef.current = at;
  const pick = (value) => {
    if (atRef.current !== q.id && list.some((x) => x.id === atRef.current)) return;
    onChange(q.id, value);
    setShowError(false);
    clearTimeout(timer.current);
    if ((q.other && value === 'Other') || q.stop === value) return; // needs more, or stops here
    const v = { ...values, [q.id]: value };
    const next = nextAfter(q.id, v);
    timer.current = setTimeout(() => (next ? goTo(next, 1) : finish()), ADVANCE_MS);
  };

  // keys on the whole page (they still work while a question slides in): 1–9 pick, Enter continues
  const keyRef = useRef(null);
  useEffect(() => {
    const listener = (e) => keyRef.current?.(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  keyRef.current = (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('[role=dialog], [role=listbox]')) return;
    if (e.key === 'Enter' && !['BUTTON', 'A', 'TEXTAREA'].includes(e.target.tagName)) {
      e.preventDefault(); // never submits the application form around this
      forward();
      return;
    }
    if (!q.options || q.type === 'list' || e.target.tagName === 'INPUT') return;
    const n = Number(e.key);
    if (n >= 1 && n <= Math.min(9, q.options.length)) {
      e.preventDefault();
      pick(q.options[n - 1]);
    }
  };
  const focusQuestion = () => {
    if (!moved.current) return;
    rootRef.current?.querySelector('.qn-card input, .qn-card [role=radio][aria-checked=true], .qn-card [role=radio], .qn-card .cs-trigger')?.focus({ preventScroll: true });
  };

  const value = values[q.id] ?? '';
  const error = showError ? errorOf(q) : null;
  const stopped = q.stop && value === q.stop;

  const body = () => {
    if (q.type === 'text')
      return (
        <input
          className="qn-input"
          value={value}
          onChange={(e) => onChange(q.id, e.target.value)}
          placeholder={q.placeholder}
          maxLength={160}
          autoComplete="off"
          aria-label={titleOf(q, values)}
          aria-invalid={Boolean(error)}
        />
      );
    if (q.type === 'country')
      return (
        <div className={`control country qn-country${error ? ' is-bad' : ''}`}>
          <CountrySelect id={`qn-${q.id}`} value={value} onChange={(code) => onChange(q.id, code)} countries={SELECTABLE_COUNTRIES} invalid={Boolean(error)} />
        </div>
      );
    if (q.type === 'list') {
      const t = filter.trim().toLowerCase();
      const shown = t ? q.options.filter((o) => o.toLowerCase().includes(t) || o === 'Other') : q.options;
      return (
        <div className="qn-select">
          <input className="qn-input qn-search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Type to search…" aria-label="Search the list" />
          <div className="qn-list" role="radiogroup" aria-label={titleOf(q, values)}>
            {shown.map((o) => (
              <button key={o} type="button" role="radio" aria-checked={value === o} className={`qn-list-item${value === o ? ' is-on' : ''}`} onClick={() => pick(o)}>
                <span>{o}</span>
                <span className="qn-tick" aria-hidden="true">
                  <CheckIcon />
                </span>
              </button>
            ))}
          </div>
        </div>
      );
    }
    const yesNo = q.type === 'yesno';
    return (
      <div className={`qn-options${yesNo ? ' is-yesno' : ''} cols-${yesNo ? 2 : q.cols ?? 1}`} role="radiogroup" aria-label={titleOf(q, values)}>
        {q.options.map((o, i) => (
          <OptionCard key={o} label={o} index={i} yesNo={yesNo} selected={value === o} onPick={() => pick(o)} />
        ))}
      </div>
    );
  };

  return (
    <div className="qn" ref={rootRef}>
      <div className="qn-progress" role="progressbar" aria-valuemin={0} aria-valuemax={expected} aria-valuenow={index} aria-label="Progress in this part">
        <motion.span animate={{ width: `${Math.max(6, (index / Math.max(expected, 1)) * 100)}%` }} transition={{ type: 'spring', stiffness: 120, damping: 22 }} />
      </div>
      <AnimatePresence mode="wait" custom={dir} initial={false}>
        <motion.div
          key={q.id}
          custom={dir}
          variants={SLIDE}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className="qn-card"
          onAnimationComplete={(def) => def === 'center' && focusQuestion()}
        >
          <div className="qn-meta">
            <span>
              Question {index + 1} of {Math.max(expected, index + 1)}
            </span>
            {q.optional && <span className="qn-optional">Optional</span>}
          </div>
          <h3 className="qn-title">{titleOf(q, values)}</h3>
          {q.help && <p className="qn-help">{q.help}</p>}
          <div key={`shake-${shake}`} className={shake ? 'ap-shake' : undefined}>
            {body()}
          </div>
          <AnimatePresence initial={false}>
            {q.other && value === 'Other' && (
              <motion.div className="qn-other" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                <label htmlFor={`qn-${q.other}`}>{q.otherTitle}</label>
                <input id={`qn-${q.other}`} className="qn-input" value={values[q.other] ?? ''} onChange={(e) => onChange(q.other, e.target.value)} maxLength={120} autoFocus />
              </motion.div>
            )}
          </AnimatePresence>
          {stopped && (
            <div className="qn-stop ap-pop" role="alert">
              <AlertIcon />
              <div>
                <strong>We can’t continue with this answer</strong>
                <p>{errors[q.id] ?? 'This answer means we cannot accept your application.'} If you answered by mistake, choose “No”.</p>
              </div>
            </div>
          )}
          {error && !stopped && (
            <p className="field-error" role="alert">
              <AlertIcon /> {error}
            </p>
          )}
          <div className="qn-actions">
            <button type="button" className="btn btn-ghost" onClick={back}>
              <span className="back-arrow">
                <ArrowRightIcon />
              </span>
              Back
            </button>
            <button type="button" className="btn btn-grow" onClick={() => forward()} disabled={Boolean(stopped)}>
              {nextAfter(q.id, values) ? (q.optional && !value ? 'Skip' : 'Continue') : 'Next part'} <ArrowRightIcon />
            </button>
          </div>
          <p className="qn-hint" aria-hidden="true">
            {q.type === 'choice' || q.type === 'yesno' ? 'Tip: press a number key to answer, Enter to continue.' : 'Press Enter to continue.'}
          </p>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export const PART_TITLES = { work: 'Education and employment', financial: 'Financial and investment profile', experience: 'Knowledge and experience', tax: 'Tax and PEP' };

/** The answers as rows for a summary: [{ part, title, rows: [{ id, question, answer }] }]. The TIN is masked. */
export function flowAnswers(values) {
  return Object.keys(FLOW).map((part) => ({
    part,
    title: PART_TITLES[part],
    rows: shownIn(part, values).map((q) => {
      let answer = values[q.id] || '—';
      if (q.type === 'country') answer = countryByCode(values[q.id])?.name ?? answer;
      if (q.id === 'tin' && values.tin) answer = '•'.repeat(Math.min(8, values.tin.length));
      if (q.other && values[q.id] === 'Other' && values[q.other]) answer = `Other: ${values[q.other]}`;
      return { id: q.id, question: titleOf(q, values), answer };
    })
  })).filter((g) => g.rows.length); // a part the client skipped (students: the financial profile) is not listed
}
