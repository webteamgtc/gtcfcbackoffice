// Quick database check: node --env-file=.env.local scripts/db-ping.mjs
// Connects the way src/lib/db.js does, runs a few queries and prints how long each took (no secrets are printed).
import mysql from 'mysql2/promise';

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST,
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  ssl: process.env.MYSQL_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  connectTimeout: 10000,
  connectionLimit: 10
});

const timed = async (label, fn) => {
  const t = Date.now();
  try {
    const r = await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('no answer after 20 s')), 20000))]);
    console.log(`${label}: ok in ${Date.now() - t} ms`, r ?? '');
  } catch (e) {
    console.log(`${label}: FAILED after ${Date.now() - t} ms → ${e.code ?? ''} ${e.message}`);
  }
};

console.log('host:', process.env.MYSQL_HOST ? 'set' : 'MISSING', '· ssl:', process.env.MYSQL_SSL === 'true');
await timed('connect + SELECT 1', async () => (await pool.execute('SELECT 1 AS ok'))[0][0]);
await timed('SELECT 1 again (same connection)', async () => (await pool.execute('SELECT 1 AS ok'))[0][0]);
await timed('client_applications count', async () => (await pool.execute('SELECT COUNT(*) AS n FROM client_applications'))[0][0]);
await pool.end();
