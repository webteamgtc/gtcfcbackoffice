// Country risk ratings: "Risk Rating Matrix - Country Risk Matrix" (public/, FATF June 2026 statuses, Nov 2026 review),
// column "Proposed GTC rating". ISO 3166-1 alpha-2 codes. Restricted = PROHIBITED / "Critical - Review Restrictions"
// (applications refused). Generated from the PDF; edit the lists here when compliance updates the matrix.
// Notes from the matrix: Equatorial Guinea and Chad rated High ("should be high"); Monaco and Bulgaria are marked
// "removed from grey list" but still High in the proposed column, so High here until compliance changes it.
export const COUNTRY_RISK_VERSION = 'Country Risk Matrix, FATF June 2026, review Nov 2026 (draft for compliance approval)';

export const COUNTRY_LISTS = {
  // 89 countries
  Low: [
    'AD', 'AS', 'AT', 'AU', 'AX', 'BE', 'BL', 'BM', 'BN', 'BQ', 'BT', 'BW', 'CA', 'CC', 'CH', 'CK', 'CL', 'CX',
    'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FK', 'FO', 'FR', 'GB', 'GE', 'GF', 'GG', 'GL', 'GP', 'GR', 'GU', 'HU',
    'IE', 'IM', 'IO', 'IS', 'IT', 'JE', 'JO', 'JP', 'KR', 'KZ', 'LI', 'LT', 'LU', 'LV', 'MF', 'MN', 'MO', 'MP',
    'MQ', 'MT', 'MU', 'MW', 'NC', 'NF', 'NL', 'NO', 'NZ', 'OM', 'PF', 'PL', 'PM', 'PN', 'PR', 'PT', 'QA', 'RE',
    'RO', 'SA', 'SE', 'SG', 'SH', 'SJ', 'SK', 'SM', 'TK', 'TW', 'US', 'UY', 'VA', 'VI', 'WF', 'YT', 'ZM'
  ],
  // 110 countries
  Medium: [
    'AE', 'AG', 'AI', 'AL', 'AM', 'AR', 'AW', 'AZ', 'BB', 'BD', 'BF', 'BH', 'BJ', 'BR', 'BS', 'BY', 'BZ', 'CG',
    'CN', 'CO', 'CR', 'CU', 'CV', 'CW', 'CY', 'DJ', 'DM', 'DO', 'DZ', 'EC', 'EG', 'EH', 'ET', 'FJ', 'FM', 'GA',
    'GD', 'GH', 'GI', 'GM', 'GN', 'GT', 'GY', 'HK', 'HN', 'ID', 'IL', 'IN', 'JM', 'KG', 'KH', 'KI', 'KM', 'KN',
    'KY', 'LC', 'LK', 'LR', 'LS', 'MA', 'MD', 'ME', 'MG', 'MH', 'MK', 'MR', 'MS', 'MV', 'MX', 'MY', 'NA', 'NE',
    'NI', 'NR', 'NU', 'PE', 'PK', 'PW', 'PY', 'RS', 'RW', 'SB', 'SC', 'SD', 'SI', 'SL', 'SN', 'SR', 'ST', 'SV',
    'SX', 'SZ', 'TC', 'TG', 'TH', 'TJ', 'TL', 'TM', 'TN', 'TO', 'TT', 'TV', 'UA', 'UG', 'UZ', 'VC', 'VU', 'WS',
    'ZA', 'ZW'
  ],
  // 42 countries
  High: [
    'AF', 'AO', 'BA', 'BG', 'BI', 'BO', 'CD', 'CF', 'CI', 'CM', 'ER', 'GQ', 'GW', 'HR', 'HT', 'IQ', 'KE', 'KW',
    'LA', 'LB', 'LY', 'MC', 'ML', 'MZ', 'NG', 'NP', 'PA', 'PG', 'PH', 'PS', 'RU', 'SO', 'SS', 'SY', 'TD', 'TR',
    'TZ', 'VE', 'VG', 'VN', 'XK', 'YE'
  ],
  // 3 countries
  Restricted: [
    'IR', 'KP', 'MM'
  ]
};

/** Applications from these countries (residence or nationality) are refused (src/lib/countries.js). */
export const RESTRICTED_COUNTRIES = COUNTRY_LISTS.Restricted;

const RATING = new Map(Object.entries(COUNTRY_LISTS).flatMap(([rating, codes]) => codes.map((c) => [c, rating])));

/** 'Low' | 'Medium' | 'High' | 'Restricted' for an ISO alpha-2 code; an unknown country counts as High. */
export const countryRisk = (code) => RATING.get(String(code ?? '').toUpperCase()) ?? 'High';

/** Sanctioned regions inside a country that is otherwise accepted (matrix rows 246–248): matched in the address. */
export const RESTRICTED_REGIONS = [
  { country: 'UA', name: 'Crimea', match: /\b(crimea|krym|sevastopol|simferopol)\b/i },
  { country: 'UA', name: 'Donetsk region', match: /\bdonetsk\b/i },
  { country: 'UA', name: 'Luhansk region', match: /\b(luhansk|lugansk)\b/i }
];
export const restrictedRegion = (country, ...texts) =>
  RESTRICTED_REGIONS.find((r) => r.country === String(country ?? '').toUpperCase() && texts.some((t) => r.match.test(String(t ?? ''))))?.name ?? null;
