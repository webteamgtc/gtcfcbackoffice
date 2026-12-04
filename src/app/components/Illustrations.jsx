/**
 * Flat isometric illustrations for the section intro screens of the application (GTCFX colours: navy, brand blue, gold).
 * Decorative only (aria-hidden). 320 × 220 each; the frame (.eq-art) gives them the tinted panel behind.
 */
const NAVY = '#0b1440';
const BLUE = '#293b93';
const SKY = '#c9d3f5';
const MIST = '#e7ebfa';
const GOLD = '#c99a62';
const GOLD_LIGHT = '#f3dfc2';
const WHITE = '#ffffff';
const line = { stroke: NAVY, strokeWidth: 1.6, strokeLinejoin: 'round', strokeLinecap: 'round' };

const Frame = ({ children }) => (
  <svg viewBox="0 0 320 220" className="eq-art-svg" aria-hidden="true" focusable="false">
    <ellipse cx="160" cy="196" rx="118" ry="14" fill={SKY} opacity="0.55" />
    {children}
  </svg>
);

/** Employment: an ID card and a folder of papers. */
export function WorkArt() {
  return (
    <Frame>
      <path d="M92 52 L182 22 L182 160 L92 190 Z" fill={MIST} {...line} />
      <path d="M100 56 L188 26 L188 164 L100 194 Z" fill={WHITE} {...line} />
      <circle cx="132" cy="84" r="17" fill={SKY} {...line} />
      <path d="M118 104 q14 -12 28 -9" fill="none" {...line} />
      <path d="M122 124 L170 108 M122 138 L160 125 M122 152 L166 137" fill="none" {...line} />
      <path d="M150 40 L196 25 L196 55 L150 70 Z" fill={SKY} {...line} />
      <path d="M158 48 L188 38 M158 58 L180 51" fill="none" {...line} />
      <path d="M190 118 L232 96 L238 104 L260 92 L268 170 L214 198 Z" fill={GOLD} {...line} />
      <path d="M196 112 L248 86 L250 160 L204 184 Z" fill={WHITE} {...line} />
      <path d="M186 124 L230 102 L236 110 L258 98 L250 178 L206 200 Z" fill={GOLD_LIGHT} {...line} />
    </Frame>
  );
}

/** Finances: bar chart on a panel, coins and a lock. */
export function MoneyArt() {
  return (
    <Frame>
      <path d="M70 70 L200 26 L250 58 L250 160 L120 204 L70 172 Z" fill={MIST} {...line} />
      <path d="M78 74 L198 34 L242 62 L242 156 L122 196 L78 168 Z" fill={WHITE} {...line} />
      <path d="M104 162 L104 128 L120 122 L120 156 Z" fill={SKY} {...line} />
      <path d="M132 152 L132 102 L148 96 L148 146 Z" fill={BLUE} {...line} />
      <path d="M160 142 L160 112 L176 106 L176 136 Z" fill={SKY} {...line} />
      <path d="M188 132 L188 70 L204 64 L204 126 Z" fill={BLUE} {...line} />
      <ellipse cx="232" cy="178" rx="30" ry="12" fill={GOLD} {...line} />
      <path d="M202 178 L202 164 A30 12 0 0 1 262 164 L262 178" fill={GOLD} {...line} />
      <ellipse cx="232" cy="164" rx="30" ry="12" fill={GOLD_LIGHT} {...line} />
      <path d="M202 164 L202 150 A30 12 0 0 1 262 150 L262 164" fill={GOLD} {...line} />
      <ellipse cx="232" cy="150" rx="30" ry="12" fill={GOLD_LIGHT} {...line} />
      <circle cx="226" cy="54" r="20" fill={WHITE} {...line} />
      <rect x="216" y="52" width="20" height="14" rx="3" fill={BLUE} />
      <path d="M220 52 v-5 a6 6 0 0 1 12 0 v5" fill="none" stroke={BLUE} strokeWidth="2.4" />
    </Frame>
  );
}

/** Experience: a rising chart on a screen and a target. */
export function ExperienceArt() {
  return (
    <Frame>
      <path d="M66 60 L196 20 L196 140 L66 180 Z" fill={MIST} {...line} />
      <path d="M74 64 L190 28 L190 136 L74 172 Z" fill={WHITE} {...line} />
      <path d="M86 150 L112 128 L136 136 L160 100 L182 78" fill="none" stroke={BLUE} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="182" cy="78" r="5" fill={GOLD} {...line} />
      <path d="M86 92 L128 79 M86 104 L114 95" fill="none" {...line} />
      <path d="M110 178 L150 166 L150 186 L110 198 Z" fill={SKY} {...line} />
      <ellipse cx="236" cy="134" rx="44" ry="44" fill={WHITE} {...line} />
      <ellipse cx="236" cy="134" rx="30" ry="30" fill={SKY} {...line} />
      <ellipse cx="236" cy="134" rx="16" ry="16" fill={WHITE} {...line} />
      <circle cx="236" cy="134" r="6" fill={GOLD} {...line} />
      <path d="M236 134 L280 92" fill="none" {...line} />
      <path d="M272 86 L286 84 L284 98 Z" fill={BLUE} {...line} />
    </Frame>
  );
}

/** Tax: stacked forms and a calculator. */
export function TaxArt() {
  return (
    <Frame>
      <path d="M58 132 L150 86 L262 140 L170 186 Z" fill={BLUE} opacity="0.9" {...line} />
      <path d="M58 124 L150 78 L262 132 L170 178 Z" fill={SKY} {...line} />
      <path d="M96 118 L162 86 L232 120 L166 152 Z" fill={WHITE} {...line} />
      <path d="M114 118 L162 95 M124 124 L172 101 M134 130 L182 107 M144 136 L192 113" fill="none" {...line} />
      <path d="M84 84 L130 62 L156 74 L110 96 Z" fill={WHITE} {...line} />
      <circle cx="106" cy="80" r="7" fill={GOLD} {...line} />
      <path d="M118 74 L136 66" fill="none" {...line} />
      <path d="M188 54 L238 30 L276 48 L226 72 Z" fill={WHITE} {...line} />
      <path d="M206 52 L216 47 L222 50 L212 55 Z M222 45 L232 40 L238 43 L228 48 Z M218 58 L228 53 L234 56 L224 61 Z M234 51 L244 46 L250 49 L240 54 Z" fill={SKY} />
      <path d="M232 36 L248 28 L256 32 L240 40 Z" fill={GOLD_LIGHT} {...line} />
    </Frame>
  );
}

/** The investor profile: a checklist and a check badge. */
export function ResultArt({ ok = true }) {
  return (
    <Frame>
      <path d="M104 52 L176 28 L176 158 L104 182 Z" fill={SKY} {...line} />
      <path d="M112 56 L184 32 L184 162 L112 186 Z" fill={WHITE} {...line} />
      <path d="M124 76 L170 61" fill="none" stroke={NAVY} strokeWidth="6" strokeLinecap="round" />
      <circle cx="128" cy="100" r="4" fill={NAVY} />
      <circle cx="128" cy="120" r="4" fill={NAVY} />
      <circle cx="128" cy="140" r="4" fill={NAVY} />
      <path d="M140 96 L172 86 M140 116 L172 106 M140 136 L166 128" fill="none" {...line} />
      <ellipse cx="208" cy="128" rx="40" ry="40" fill={ok ? '#bfe5d0' : GOLD_LIGHT} {...line} />
      <ellipse cx="208" cy="128" rx="30" ry="30" fill={ok ? '#e5f5ec' : '#fff3dc'} {...line} />
      {ok ? (
        <path d="M192 128 L204 140 L226 114" fill="none" stroke="#157a52" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M208 112 L208 132 M208 144 L208 145" fill="none" stroke="#9a5600" strokeWidth="6" strokeLinecap="round" />
      )}
    </Frame>
  );
}

/** Legal: a document with a pen. */
export function LegalArt() {
  return (
    <Frame>
      <path d="M96 48 L190 20 L218 44 L218 168 L124 196 L96 172 Z" fill={MIST} {...line} />
      <path d="M104 52 L188 28 L210 48 L210 164 L126 188 L104 168 Z" fill={WHITE} {...line} />
      <path d="M120 80 L190 60 M120 98 L190 78 M120 116 L178 99 M120 134 L184 116" fill="none" {...line} />
      <path d="M130 162 q12 -14 22 -4 q8 8 18 -6" fill="none" stroke={BLUE} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M226 74 L254 60 L196 170 L184 178 L186 164 Z" fill={GOLD} {...line} />
      <path d="M226 74 L254 60 L258 70 L230 84 Z" fill={NAVY} />
    </Frame>
  );
}
