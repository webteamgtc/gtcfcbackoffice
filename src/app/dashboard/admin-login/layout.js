import '@/app/dashboard-admin/admin.css';

export const metadata = { title: 'Administrator Sign In', robots: { index: false, follow: false } };

export default function AdminLoginLayout({ children }) {
  return <div className="ad">{children}</div>;
}
