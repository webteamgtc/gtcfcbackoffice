import { requireAdminUser } from '@/lib/admin';
import { countryByCode } from '@/lib/countries';
import { getActiveMatrix, listMatrixVersions } from '@/lib/riskMatrixStore';
import AdminShell from '../AdminShell';
import { dateTime } from '../format';
import MatrixEditor from './MatrixEditor';

export const dynamic = 'force-dynamic';

export default async function RiskMatrixPage() {
  const user = await requireAdminUser('matrix');
  const [active, versions] = await Promise.all([getActiveMatrix(), listMatrixVersions(20)]);
  const countries = Object.keys(active.matrix.countries)
    .map((code) => ({ code, name: countryByCode(code)?.name ?? code, flag: countryByCode(code)?.flag ?? '' }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <AdminShell admin={user.email} active="risk-matrix">
      <section className="ad-page-head">
        <div>
          <h1>Risk matrix</h1>
          <p className="ad-muted">
            The scores, weights and ratings used to rate every new application. Saving makes a new version; earlier versions are kept and can be restored. Applications already
            submitted keep their rating until someone recalculates them on the application page.
          </p>
          <p className="ad-muted">
            In force: <strong>{active.label}</strong>
            {active.savedBy ? ` · saved by ${active.savedBy} on ${dateTime(active.savedAt)}` : ' (built in: nothing saved yet)'}
            {active.note ? ` · “${active.note}”` : ''}
          </p>
        </div>
      </section>
      <MatrixEditor
        matrix={active.matrix}
        countries={countries}
        versions={versions.map((v) => ({ id: v.id, note: v.note, createdBy: v.createdBy, createdAt: dateTime(v.createdAt) }))}
        activeId={active.id}
      />
    </AdminShell>
  );
}
