import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { buildSeed } from "./seed";
import type { Activity, Database } from "./types";

/**
 * MVP persistence: a single JSON file plus an uploads folder under POWERBID_DATA_DIR
 * (default ./.data). Every read and write goes through this module, so moving to
 * Postgres/Supabase later means replacing this file, not the routes.
 *
 * Note: serverless hosts (e.g. Netlify Functions) do not keep local files between
 * requests, so production needs a real database and object storage.
 */

const DATA_DIR = path.resolve(process.env.POWERBID_DATA_DIR ?? ".data");
const DB_FILE = path.join(DATA_DIR, "powerbid.json");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

let cache: Database | null = null;

function ensureDirs() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export function getDb(): Database {
  if (cache) return cache;
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    cache = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Database;
  } else {
    cache = buildSeed();
    persist(cache);
  }
  return cache;
}

function persist(db: Database) {
  ensureDirs();
  const tmp = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

/** Apply a change to the database and write it to disk. */
export function mutate<T>(fn: (db: Database) => T): T {
  const db = getDb();
  const result = fn(db);
  persist(db);
  return result;
}

/** Restore the demo data set (used by the "Reset demo data" button). */
export function resetDb() {
  cache = buildSeed();
  persist(cache);
}

export function newId(prefix: string) {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

export function logActivity(db: Database, projectId: string, userId: string, message: string) {
  const entry: Activity = {
    id: newId("act"),
    projectId,
    at: new Date().toISOString(),
    userId,
    message,
  };
  db.activity.push(entry);
}
