import fs from "node:fs";
import mysql from "mysql2/promise";

const envPath = new URL("../.env", import.meta.url);
const env = Object.fromEntries(
  fs
    .readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1)];
    }),
);

const killIdle = process.argv.includes("--kill-idle");
const setTimeouts = process.argv.includes("--set-timeouts");
const idleSeconds = Number(
  process.argv.find((a) => a.startsWith("--idle="))?.slice(7) ?? 60,
);

const conn = await mysql.createConnection({
  host: env.DB_HOST,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  port: Number(env.DB_PORT || 3306),
});

try {
  const [vars] = await conn.query("SHOW VARIABLES LIKE 'max_connections'");
  const [st] = await conn.query(
    "SHOW STATUS WHERE Variable_name IN ('Threads_connected','Max_used_connections')",
  );
  const [pl] = await conn.query(`
    SELECT id, user, host, db, command, time, state
    FROM information_schema.processlist
    ORDER BY time DESC
  `);

  console.log("max_connections:", vars[0]?.Value);
  for (const row of st) console.log(`${row.Variable_name}:`, row.Value);
  console.log("processlist count:", pl.length);
  console.table(pl);

  if (setTimeouts) {
    const [before] = await conn.query(
      "SHOW GLOBAL VARIABLES WHERE Variable_name IN ('wait_timeout','interactive_timeout')",
    );
    console.log("timeouts before:", before);
    await conn.query("SET GLOBAL wait_timeout = 60");
    await conn.query("SET GLOBAL interactive_timeout = 60");
    const [after] = await conn.query(
      "SHOW GLOBAL VARIABLES WHERE Variable_name IN ('wait_timeout','interactive_timeout')",
    );
    console.log("timeouts after:", after);
  }

  if (killIdle) {
    const victims = pl.filter(
      (r) =>
        r.command === "Sleep" &&
        Number(r.time) >= idleSeconds &&
        r.user !== "system user" &&
        r.user !== "event_scheduler",
    );
    console.log(`Killing ${victims.length} idle Sleep connections (>= ${idleSeconds}s)...`);
    for (const r of victims) {
      try {
        await conn.query(`KILL ${Number(r.id)}`);
        console.log("killed", r.id, r.user, r.host, `sleep ${r.time}s`);
      } catch (err) {
        console.warn("kill failed", r.id, err.message);
      }
    }
    const [st2] = await conn.query(
      "SHOW STATUS WHERE Variable_name = 'Threads_connected'",
    );
    console.log("Threads_connected after:", st2[0]?.Value);
  }
} finally {
  await conn.end();
}
