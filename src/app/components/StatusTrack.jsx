/**
 * A short vertical tracker of where the client's application stands (result pages: /success, /failed).
 * Presentation only. `steps`: [{ title, text?, state: 'done' | 'current' | 'waiting' | 'bad' | 'todo', action? }]
 * Styles: .track in src/app/apply/apply.css.
 */
import { AlertIcon, CheckIcon, ClockIcon } from './icons';

const ICONS = { done: CheckIcon, bad: AlertIcon, waiting: ClockIcon };

export default function StatusTrack({ steps, label = 'Your application' }) {
  return (
    <ol className="track" aria-label={label}>
      {steps.map((s, i) => {
        const Icon = ICONS[s.state];
        return (
          <li key={s.title} className={`is-${s.state}`} aria-current={s.state === 'current' ? 'step' : undefined}>
            <span className="track-dot" aria-hidden="true">
              {s.state === 'current' ? <i className="track-spin" /> : Icon ? <Icon /> : i + 1}
            </span>
            <span className="track-text">
              <strong>{s.title}</strong>
              {s.text && <small>{s.text}</small>}
              {s.action}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
