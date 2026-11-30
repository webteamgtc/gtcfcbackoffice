import './globals.css';
import { BRAND } from '@/lib/brand';

// each page gives a short title; the template adds the company name ("Apply Online | GTCFX Securities Brokers")
export const metadata = {
  title: { default: `${BRAND.title} | ${BRAND.name}`, template: `%s | ${BRAND.name}` },
  description: BRAND.description,
  applicationName: BRAND.name,
  // a private client portal: kept out of search engines
  robots: { index: false, follow: false },
  openGraph: { title: `${BRAND.title} | ${BRAND.name}`, description: BRAND.description, siteName: BRAND.name, type: 'website', locale: 'en_AE' }
};
export const viewport = { themeColor: '#0b1440' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
