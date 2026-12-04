// Does an idle database connection still answer? node --env-file=.env.local scripts/db-idle-test.mjs [seconds idle, default 130]
import mysql from 'mysql2/promise';

const idle = Number(process.argv[2] || 130);
const conn = await mysql.createConnection({
  host: process.env.MYSQL_HOST,
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  ssl: process.env.MYSQL_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  connectTimeout: 10000
});
const ask = async (label) => {
  const t = Date.now();
  let timer;
  const give = new Promise((_, rej) => (timer = setTimeout(() => rej(new Error('no answer after 25 s')), 25000)));
  try {
    await Promise.race([conn.query('SELECT 1'), give]);
    console.log(`${label}: ok in ${Date.now() - t} ms`);
  } catch (e) {
    console.log(`${label}: FAILED after ${Date.now() - t} ms → ${e.message}`);
  }
  clearTimeout(timer);
};
await ask('first query');
console.log(`idle for ${idle} s …`);
await new Promise((r) => setTimeout(r, idle * 1000));
await ask(`query after ${idle} s idle`);
process.exit(0);
