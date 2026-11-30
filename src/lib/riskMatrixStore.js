import 'server-only';
import { query, queryOne } from '@/lib/db';
import { DEFAULT_MATRIX, normalizeMatrix } from '@/lib/riskMatrix';

/**
 * The risk matrix in force: the newest row of risk_matrix (saved from the back office's Risk matrix page), or the
 * defaults of src/lib/riskMatrix.js when none was saved yet or the table is missing. Rows are only ever added, so the
 * version an application was rated with stays readable.
 * Kept in memory for 30 seconds; saving here clears it at once on this server.
 */
const TTL = 30_000;
const cacheKey = '_riskMatrixCache';

const label = (row) => (row ? `Version ${row.id}` : 'Default matrix');
const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

/** → { matrix, id (null for the defaults), label, savedBy, savedAt, note } */
export async function getActiveMatrix() {
  const c = globalThis[cacheKey];
  if (c && Date.now() - c.at < TTL) return c.value;
  let value;
  try {
    const row = await queryOne('SELECT id, config, note, created_by, created_at FROM risk_matrix ORDER BY id DESC LIMIT 1');
    value = row
      ? { matrix: normalizeMatrix(parse(row.config)).matrix, id: row.id, label: label(row), savedBy: row.created_by, savedAt: row.created_at, note: row.note }
      : { matrix: DEFAULT_MATRIX, id: null, label: label(null), savedBy: null, savedAt: null, note: null };
  } catch (err) {
    // no table yet (npm run db:migrate) or no database: rate with the defaults rather than refuse applications
    console.error('[risk-matrix] using the defaults:', err.message);
    return { matrix: DEFAULT_MATRIX, id: null, label: label(null), savedBy: null, savedAt: null, note: null };
  }
  globalThis[cacheKey] = { at: Date.now(), value };
  return value;
}

/** Saves a new version → { id } (throws with .errors when the matrix is not valid). */
export async function saveMatrix(input, note, adminEmail) {
  const { matrix, errors } = normalizeMatrix(input);
  if (errors.length) throw Object.assign(new Error('Invalid matrix'), { errors });
  const res = await query('INSERT INTO risk_matrix (config, note, created_by) VALUES (?, ?, ?)', [JSON.stringify(matrix), note ? String(note).slice(0, 500) : null, adminEmail]);
  globalThis[cacheKey] = null;
  return { id: res.insertId, matrix };
}

/** The saved versions, newest first (without their content). */
export const listMatrixVersions = (limit = 20) =>
  query(`SELECT id, note, created_by AS createdBy, created_at AS createdAt FROM risk_matrix ORDER BY id DESC LIMIT ${Number(limit) | 0}`).catch(() => []);

/** One saved version's matrix, or null. */
export async function getMatrixVersion(id) {
  if (!/^\d+$/.test(String(id))) return null;
  const row = await queryOne('SELECT id, config, note, created_by, created_at FROM risk_matrix WHERE id = ?', [id]);
  return row ? { matrix: normalizeMatrix(parse(row.config)).matrix, id: row.id, label: label(row), savedBy: row.created_by, savedAt: row.created_at, note: row.note } : null;
}
