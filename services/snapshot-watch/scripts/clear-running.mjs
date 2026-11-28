import '../src/bootstrap/loadEnv.js';
import { getPool, runsTable } from '../src/db.js';

const db = getPool();
const t = runsTable();
const [res] = await db.query(
  `UPDATE \`${t}\`
   SET finished_at = ?, status = 'error',
       note = COALESCE(note, 'Marked stale after restart')
   WHERE status = 'running'`,
  [new Date()],
);
console.log('cleared', res.affectedRows || 0);
await db.end();
