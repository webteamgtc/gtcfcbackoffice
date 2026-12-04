// Which columns of a table may be empty? node --env-file=.env.local scripts/db-columns.mjs [table] [column,column,...]
import mysql from 'mysql2/promise';

const [table = 'client_applications', cols = ''] = process.argv.slice(2);
const conn = await mysql.createConnection({
  host: process.env.MYSQL_HOST,
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE,
  ssl: process.env.MYSQL_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
  connectTimeout: 10000
});
const [rows] = await conn.query(
  'SELECT COLUMN_NAME AS name, COLUMN_TYPE AS type, IS_NULLABLE AS nullable, COLUMN_DEFAULT AS dflt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION',
  [table]
);
const want = cols ? cols.split(',') : null;
for (const r of rows) if (!want || want.includes(r.name)) console.log(r.name.padEnd(22), String(r.type).padEnd(16), r.nullable === 'YES' ? 'NULL allowed' : 'NOT NULL', r.dflt === null ? '' : `default ${r.dflt}`);
await conn.end();
