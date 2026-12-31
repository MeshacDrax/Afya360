import pg from "pg";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";

const url = process.env.DATABASE_URL;
export const cloud = Boolean(url);
const pool =
  cloud &&
  new pg.Pool({
    connectionString: url,
    max: 3,
    connectionTimeoutMillis: 10000,
  });
const sqlite =
  !cloud &&
  new DatabaseSync(
    process.env.VERCEL ? ":memory:" : process.env.DB || "afya.db",
  );
const digest = (token) => createHash("sha256").update(token).digest("hex");
const schema = [
  "CREATE TABLE IF NOT EXISTS records (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, data TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS afya_sessions (digest TEXT PRIMARY KEY, staff_id INTEGER NOT NULL, expires BIGINT NOT NULL)",
];
let ready;
async function init(client) {
  for (const sql of schema) await client.query(sql);
}
if (sqlite) for (const sql of schema) sqlite.exec(sql);

// Serialize mutations across function instances. Only touched rows are persisted.
export async function transact(token, write, operation) {
  const client = cloud ? await pool.connect() : null;
  const query = async (sql, args = []) =>
    client
      ? (await client.query(sql, args)).rows
      : sqlite.prepare(sql.replace(/\$\d+/g, "?")).all(...args);
  try {
    if (client) {
      ready ??= init(client).catch((e) => {
        ready = null;
        throw e;
      });
      await ready;
      await query("BEGIN");
      if (write) await query("LOCK TABLE records IN SHARE ROW EXCLUSIVE MODE");
    } else sqlite.exec("BEGIN IMMEDIATE");
    const entries = await query("SELECT * FROM records ORDER BY id DESC");
    const records = entries.map((r) => ({
      ...JSON.parse(r.data),
      id: r.id,
      kind: r.kind,
    }));
    const dirty = new Map();
    const save = (r) => {
      dirty.set(r.id, r);
      return r.id;
    };
    const now = Date.now();
    const store = {
      expired: await query(
        "DELETE FROM afya_sessions WHERE expires<=$1 RETURNING staff_id, expires",
        [now],
      ),
      all: () => records,
      add(kind, data) {
        let r = { ...data, kind, id: (records[0]?.id || 0) + 1 };
        records.unshift(r);
        return save(r);
      },
      update(r, data) {
        save(Object.assign(r, data));
      },
      session: token
        ? (
            await query(
              "SELECT staff_id AS id FROM afya_sessions WHERE digest=$1 AND expires>$2",
              [digest(token), now],
            )
          )[0]
        : null,
    };
    const result = operation(store);
    if (result.error) {
      await query("ROLLBACK");
      return result;
    }
    if (store.revoke) {
      // Password changes rotate the current session without signing it out.
      const ended = await query(
        "DELETE FROM afya_sessions WHERE staff_id=$1 AND digest<>$2 RETURNING staff_id",
        [store.revoke, store.login ? digest(token) : ""],
      );
      if (ended.length) store.onRevoke(ended.length);
    }
    for (const { id, kind, ...data } of dirty.values()) {
      await query(
        "INSERT INTO records(id,kind,data) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
        [id, kind, JSON.stringify(data)],
      );
    }
    if (store.logout || store.login) {
      await query("DELETE FROM afya_sessions WHERE digest=$1", [
        digest(token || ""),
      ]);
      if (store.login)
        await query(
          "INSERT INTO afya_sessions(digest,staff_id,expires) VALUES($1,$2,$3)",
          [digest(store.login.token), store.login.id, Date.now() + 28800000],
        );
    }
    await query("COMMIT");
    return result;
  } catch (e) {
    try {
      await query("ROLLBACK");
    } catch {}
    throw e;
  } finally {
    client?.release();
  }
}
