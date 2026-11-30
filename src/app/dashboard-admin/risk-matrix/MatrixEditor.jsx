'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { COUNTRY_RATINGS, matrixChanges, RATINGS } from '@/lib/riskMatrix';
import { saveRiskMatrix } from './actions';

/** The editable risk matrix (src/lib/riskMatrix.js): every number and rating, saved as a new version with a note. */

const clone = (o) => JSON.parse(JSON.stringify(o));
const setIn = (obj, path, value) => {
  const next = clone(obj);
  let o = next;
  for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
  o[path[path.length - 1]] = value;
  return next;
};

function Num({ value, onChange, step = '0.001', label }) {
  return <input className="ad-in ad-in-sm ad-in-num" type="number" min="0" step={step} value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} aria-label={label} />;
}
function Rating({ value, onChange, list = RATINGS, label }) {
  return (
    <select className={`ad-in ad-in-sm ad-r-${value}`} style={{ width: 130 }} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {list.map((r) => (
        <option key={r} value={r}>
          {r}
        </option>
      ))}
    </select>
  );
}
function Tick({ checked, onChange, children }) {
  return (
    <label className="ad-check-inline">
      <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange(e.target.checked)} /> {children}
    </label>
  );
}
function Section({ title, hint, children }) {
  return (
    <section className="ad-card ad-section">
      <header>
        <h2>{title}</h2>
        {hint && <p className="ad-muted">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

export default function MatrixEditor({ matrix: saved, countries, versions, activeId }) {
  const router = useRouter();
  const [m, setM] = useState(() => clone(saved));
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const [countryQ, setCountryQ] = useState('');
  const [countryFilter, setCountryFilter] = useState('');
  const set = (path) => (value) => setM((cur) => setIn(cur, path, value));
  const changes = useMemo(() => matrixChanges(saved, m), [saved, m]);
  const changedPaths = useMemo(() => new Set(changes.map((c) => c.path)), [changes]);
  const rowChanged = (prefix) => changes.some((c) => c.path.startsWith(prefix));

  const save = (restoreId = null) =>
    start(async () => {
      setMsg(null);
      const res = await saveRiskMatrix(restoreId ? {} : m, note, restoreId).catch(() => ({ error: 'Could not reach the server.' }));
      if (res?.error) return setMsg({ error: res.error });
      setMsg({ ok: `Saved as version ${res.id} (${res.changes} change${res.changes === 1 ? '' : 's'}). New applications use it from now on.` });
      setNote('');
      router.refresh();
    });
  const restore = (id, label) => {
    if (note.trim().length < 5) return setMsg({ error: 'Write a note first (why you restore it), then press Restore.' });
    if (window.confirm(`Make ${label} the matrix in force again? It is saved as a new version.`)) save(id);
  };

  const counts = COUNTRY_RATINGS.reduce((o, r) => ({ ...o, [r]: Object.values(m.countries).filter((x) => x === r).length }), {});
  const shownCountries = countries.filter(
    (c) => (!countryFilter || m.countries[c.code] === countryFilter) && (!countryQ || `${c.name} ${c.code}`.toLowerCase().includes(countryQ.toLowerCase()))
  );

  // a worked example with the edited numbers, so the effect of a change is visible
  const example = (() => {
    const w = (s, x) => Math.round(Number(s) * Number(x) * 1000) / 1000;
    const total = w(m.residency.scores.Medium, m.residency.weight) + w(m.nationality.scores.Medium, m.nationality.weight) + w(m.delivery.score, m.delivery.weight) + w(m.ratingScores.Low, m.occupation.levelWeights['Senior Manager']) + w(m.ratingScores.Low, m.sourceOfFundsWeight);
    const t = Math.round(total * 1000) / 1000;
    return { total: t, rating: t >= m.thresholds.high ? 'High' : t >= m.thresholds.medium ? 'Medium' : 'Low' };
  })();

  return (
    <>
      <Section title="Rating thresholds and scores" hint="Total weightage of all factors → rating. Score of a Low / Medium / High industry or source of income.">
        <table className="ad-mtable">
          <tbody>
            <tr className={rowChanged('thresholds') ? 'is-changed' : ''}>
              <td>Medium from total</td>
              <td>
                <Num value={m.thresholds.medium} onChange={set(['thresholds', 'medium'])} label="Medium threshold" />
              </td>
              <td>High from total</td>
              <td>
                <Num value={m.thresholds.high} onChange={set(['thresholds', 'high'])} label="High threshold" />
              </td>
            </tr>
            <tr className={rowChanged('ratingScores') ? 'is-changed' : ''}>
              {RATINGS.map((r) => (
                <td key={r} colSpan={r === 'High' ? 2 : 1}>
                  <span className={`ad-r-${r}`}>{r}</span> score <Num value={m.ratingScores[r]} onChange={set(['ratingScores', r])} label={`${r} score`} />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        <p className="ad-muted" style={{ marginTop: 10 }}>
          Example with these numbers: UAE resident, Medium-risk nationality, senior manager in a Low-risk industry, paid a salary → total <strong>{example.total}</strong> ={' '}
          <strong className={`ad-r-${example.rating}`}>{example.rating}</strong>.
        </p>
      </Section>

      <Section title="Country factors" hint="Score of each country rating and the factor's weight (weightage = score × weight). A Restricted residency or nationality is always rejected.">
        <table className="ad-mtable">
          <thead>
            <tr>
              <th>Factor</th>
              {COUNTRY_RATINGS.map((r) => (
                <th key={r}>{r}</th>
              ))}
              <th>Weight</th>
            </tr>
          </thead>
          <tbody>
            {[
              ['residency', 'Residency'],
              ['nationality', 'Nationality']
            ].map(([k, label]) => (
              <tr key={k} className={rowChanged(k) ? 'is-changed' : ''}>
                <td>{label}</td>
                {COUNTRY_RATINGS.map((r) => (
                  <td key={r}>
                    <Num value={m[k].scores[r]} onChange={set([k, 'scores', r])} label={`${label} ${r}`} />
                  </td>
                ))}
                <td>
                  <Num value={m[k].weight} onChange={set([k, 'weight'])} label={`${label} weight`} />
                </td>
              </tr>
            ))}
            <tr className={rowChanged('rules.unknownCountry') ? 'is-changed' : ''}>
              <td colSpan={6}>
                A country not in the list counts as <Rating list={COUNTRY_RATINGS} value={m.rules.unknownCountry} onChange={set(['rules', 'unknownCountry'])} label="Unknown country" />
              </td>
            </tr>
          </tbody>
        </table>
      </Section>

      <Section title="Delivery channel and PEP">
        <table className="ad-mtable">
          <thead>
            <tr>
              <th>Factor</th>
              <th>Rating</th>
              <th>Score</th>
              <th>Weight</th>
            </tr>
          </thead>
          <tbody>
            <tr className={rowChanged('delivery') ? 'is-changed' : ''}>
              <td>Delivery channel (online)</td>
              <td>
                <Rating value={m.delivery.rating} onChange={set(['delivery', 'rating'])} label="Delivery rating" />
              </td>
              <td>
                <Num value={m.delivery.score} onChange={set(['delivery', 'score'])} label="Delivery score" />
              </td>
              <td>
                <Num value={m.delivery.weight} onChange={set(['delivery', 'weight'])} label="Delivery weight" />
              </td>
            </tr>
            {[
              ['local', 'Local (UAE) PEP'],
              ['foreign', 'Foreign PEP']
            ].map(([k, label]) => (
              <tr key={k} className={rowChanged(`pep.${k}`) ? 'is-changed' : ''}>
                <td>{label}</td>
                <td>
                  <Rating value={m.pep[k].rating} onChange={set(['pep', k, 'rating'])} label={`${label} rating`} />
                </td>
                <td>
                  <Num value={m.pep[k].score} onChange={set(['pep', k, 'score'])} label={`${label} score`} />
                </td>
                <td>{k === 'local' ? <Num value={m.pep.weight} onChange={set(['pep', 'weight'])} label="PEP weight" /> : <span className="ad-muted">same</span>}</td>
              </tr>
            ))}
            <tr className={rowChanged('pep.review') ? 'is-changed' : ''}>
              <td colSpan={4}>
                <Tick checked={m.pep.review} onChange={set(['pep', 'review'])}>
                  A PEP always needs a compliance review
                </Tick>
              </td>
            </tr>
          </tbody>
        </table>
      </Section>

      <Section title="Occupation" hint="Employed or retired: industry score × the weight of the employment level. Self-employed: industry score × the self-employed weight.">
        <table className="ad-mtable">
          <tbody>
            {Object.keys(m.occupation.levelWeights).map((lvl) => (
              <tr key={lvl} className={changedPaths.has(`occupation.levelWeights.${lvl}`) ? 'is-changed' : ''}>
                <td>Level: {lvl}</td>
                <td colSpan={3}>
                  weight <Num value={m.occupation.levelWeights[lvl]} onChange={set(['occupation', 'levelWeights', lvl])} label={`${lvl} weight`} />
                </td>
              </tr>
            ))}
            <tr className={changedPaths.has('occupation.selfEmployedWeight') ? 'is-changed' : ''}>
              <td>Self-employed</td>
              <td colSpan={3}>
                weight <Num value={m.occupation.selfEmployedWeight} onChange={set(['occupation', 'selfEmployedWeight'])} label="Self-employed weight" />
              </td>
            </tr>
            {[
              ['student', 'Student'],
              ['noOccupation', 'Unemployed / homemaker']
            ].map(([k, label]) => (
              <tr key={k} className={rowChanged(`occupation.${k}`) ? 'is-changed' : ''}>
                <td>{label}</td>
                <td>
                  <Rating value={m.occupation[k].rating} onChange={set(['occupation', k, 'rating'])} label={`${label} rating`} />
                </td>
                <td>
                  score <Num value={m.occupation[k].score} onChange={set(['occupation', k, 'score'])} label={`${label} score`} /> × <Num value={m.occupation[k].weight} onChange={set(['occupation', k, 'weight'])} label={`${label} weight`} />
                </td>
                <td>
                  {k === 'noOccupation' && (
                    <span className="ad-actions">
                      <Tick checked={m.occupation.noOccupation.forceHigh} onChange={set(['occupation', 'noOccupation', 'forceHigh'])}>
                        Force High
                      </Tick>
                      <Tick checked={m.occupation.noOccupation.review} onChange={set(['occupation', 'noOccupation', 'review'])}>
                        Review
                      </Tick>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Industries" hint="“Force High” makes the client High risk whatever the total; “Review” sends the application to compliance review before the MAX account is opened.">
        <div className="ad-mtable-scroll">
          <table className="ad-mtable">
            <thead>
              <tr>
                <th>Industry</th>
                <th>Rating</th>
                <th>Overrides</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(m.industries).map(([name, r]) => (
                <tr key={name} className={rowChanged(`industries.${name}.`) ? 'is-changed' : ''}>
                  <td>{name}</td>
                  <td>
                    <Rating value={r.rating} onChange={set(['industries', name, 'rating'])} label={`${name} rating`} />
                  </td>
                  <td>
                    <span className="ad-actions">
                      <Tick checked={r.forceHigh} onChange={set(['industries', name, 'forceHigh'])}>
                        Force High
                      </Tick>
                      <Tick checked={r.review} onChange={set(['industries', name, 'review'])}>
                        Review
                      </Tick>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section title="Job titles" hint="A job title marked “High – EDD” sends the application to compliance review (enhanced due diligence). The note is shown as the reason.">
        <table className="ad-mtable">
          <thead>
            <tr>
              <th>Job title</th>
              <th>High – EDD</th>
              <th>Note</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(m.jobTitles).map(([name, r]) => (
              <tr key={name} className={rowChanged(`jobTitles.${name}.`) ? 'is-changed' : ''}>
                <td>{name}</td>
                <td>
                  <Tick checked={r.edd} onChange={set(['jobTitles', name, 'edd'])}>
                    EDD
                  </Tick>
                </td>
                <td>
                  <input className="ad-in ad-in-sm" value={r.note} maxLength={200} onChange={(e) => set(['jobTitles', name, 'note'])(e.target.value)} aria-label={`${name} note`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Source of income" hint="The client's source of funds answer, its rating and the factor weight.">
        <table className="ad-mtable">
          <thead>
            <tr>
              <th>Answer</th>
              <th>Counts as</th>
              <th>Rating</th>
              <th>Review</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(m.sourceOfFunds).map(([name, r]) => (
              <tr key={name} className={rowChanged(`sourceOfFunds.${name}.`) ? 'is-changed' : ''}>
                <td>{name}</td>
                <td>
                  <input className="ad-in ad-in-sm" value={r.as} maxLength={100} onChange={(e) => set(['sourceOfFunds', name, 'as'])(e.target.value)} aria-label={`${name} counts as`} />
                </td>
                <td>
                  <Rating value={r.rating} onChange={set(['sourceOfFunds', name, 'rating'])} label={`${name} rating`} />
                </td>
                <td>
                  <Tick checked={r.review} onChange={set(['sourceOfFunds', name, 'review'])}>
                    Review
                  </Tick>
                </td>
              </tr>
            ))}
            <tr className={changedPaths.has('sourceOfFundsWeight') ? 'is-changed' : ''}>
              <td colSpan={4}>
                Weight of the source of income factor <Num value={m.sourceOfFundsWeight} onChange={set(['sourceOfFundsWeight'])} label="Source of income weight" />
              </td>
            </tr>
          </tbody>
        </table>
      </Section>

      <Section title="Other compliance reviews" hint="Our own review triggers on top of the matrix's overrides.">
        <div className="ad-mform">
          <Tick checked={m.rules.reviewHighTotal} onChange={set(['rules', 'reviewHighTotal'])}>
            Every High-risk total needs a review
          </Tick>
          <Tick checked={m.rules.reviewConflictUnticked} onChange={set(['rules', 'reviewConflictUnticked'])}>
            The client did not confirm the conflict-of-interest declaration
          </Tick>
          <Tick checked={m.rules.reviewSourceOfWealthOther} onChange={set(['rules', 'reviewSourceOfWealthOther'])}>
            Source of wealth “Other” (free text) needs a review
          </Tick>
        </div>
      </Section>

      <Section title="Countries" hint="Rating of each country, used for residency and nationality. Restricted = applications are refused.">
        <div className="ad-filters">
          <input className="ad-in" style={{ flex: '1 1 220px' }} type="search" placeholder="Search country or code" value={countryQ} onChange={(e) => setCountryQ(e.target.value)} aria-label="Search countries" />
          <div className="ad-chips">
            <button type="button" className={`ad-chip${countryFilter === '' ? ' is-active' : ''}`} onClick={() => setCountryFilter('')}>
              All <b>{countries.length}</b>
            </button>
            {COUNTRY_RATINGS.map((r) => (
              <button key={r} type="button" className={`ad-chip${countryFilter === r ? ' is-active' : ''}`} onClick={() => setCountryFilter(r)}>
                {r} <b>{counts[r]}</b>
              </button>
            ))}
          </div>
        </div>
        <div className="ad-mtable-scroll">
          <table className="ad-mtable">
            <thead>
              <tr>
                <th>Country</th>
                <th>Code</th>
                <th>Rating</th>
              </tr>
            </thead>
            <tbody>
              {shownCountries.map((c) => (
                <tr key={c.code} className={changedPaths.has(`countries.${c.code}`) ? 'is-changed' : ''}>
                  <td>
                    {c.flag} {c.name}
                  </td>
                  <td>{c.code}</td>
                  <td>
                    <Rating list={COUNTRY_RATINGS} value={m.countries[c.code]} onChange={set(['countries', c.code])} label={`${c.name} rating`} />
                  </td>
                </tr>
              ))}
              {shownCountries.length === 0 && (
                <tr>
                  <td colSpan={3} className="ad-muted">
                    No country matches.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="ad-muted" style={{ marginTop: 8 }}>
          Setting a country to Restricted refuses its applications when they are submitted. The country list in the application form itself only blocks the countries restricted in the code (Iran, North Korea, Myanmar), so a client from a newly restricted country fills in the form and is refused at the end.
        </p>
      </Section>

      <Section title="Saved versions" hint="Every save is kept. Restoring saves that version again as the newest one (with your note).">
        <table className="ad-mtable">
          <thead>
            <tr>
              <th>Version</th>
              <th>Saved</th>
              <th>Note</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {versions.map((v) => (
              <tr key={v.id}>
                <td>
                  {v.id} {v.id === activeId && <span className="ad-tag">In force</span>}
                </td>
                <td>
                  {v.createdAt}
                  <small className="ad-muted" style={{ display: 'block' }}>
                    {v.createdBy}
                  </small>
                </td>
                <td>{v.note}</td>
                <td>
                  {v.id !== activeId && (
                    <button type="button" className="ad-btn ad-btn-ghost ad-btn-small" disabled={pending} onClick={() => restore(v.id, `version ${v.id}`)}>
                      Restore
                    </button>
                  )}
                </td>
              </tr>
            ))}
            <tr>
              <td>Default</td>
              <td colSpan={2} className="ad-muted">
                The matrix as built from the Risk Rating Matrix PDFs{activeId === null ? ' (in force)' : ''}
              </td>
              <td>
                {activeId !== null && (
                  <button type="button" className="ad-btn ad-btn-ghost ad-btn-small" disabled={pending} onClick={() => restore('default', 'the default matrix')}>
                    Restore
                  </button>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </Section>

      <div className="ad-sticky-bar">
        <strong>{changes.length ? `${changes.length} unsaved change${changes.length === 1 ? '' : 's'}` : 'No changes'}</strong>
        <input className="ad-in" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Note for the log, e.g. “Compliance review Dec 2026: Turkey to Medium”" aria-label="Note" />
        <button type="button" className="ad-btn ad-btn-light ad-btn-small" disabled={pending || !changes.length} onClick={() => save()}>
          {pending ? 'Saving…' : 'Save new version'}
        </button>
        <button type="button" className="ad-btn ad-btn-ghost ad-btn-small" disabled={pending || !changes.length} onClick={() => setM(clone(saved))}>
          Undo changes
        </button>
        {msg?.error && <span className="ad-error-text">{msg.error}</span>}
        {msg?.ok && <span className="ad-ok-text">{msg.ok}</span>}
      </div>
    </>
  );
}
