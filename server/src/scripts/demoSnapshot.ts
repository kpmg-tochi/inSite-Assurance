/**
 * Demo database snapshot and restore (2026-11-30), for resetting the client demo between run-throughs.
 *
 *   npm run demo:restore                 restores the demo-ready snapshot (DEFAULT_SNAPSHOT)
 *   npm run demo:restore -- <file.dump>  restores another snapshot (a name in the backup folder, or a path)
 *   npm run demo:snapshot                takes a snapshot: insite_assurance_<today>_demo.dump
 *   npm run demo:snapshot -- <name>      takes a snapshot under that name (".dump" added); --force overwrites
 *
 * The database is the one `DATABASE_URL` in server/.env names; snapshots live in the folder beside the
 * repository (`../insite_db_backups`). Restore drops and recreates that database (connections are
 * closed with FORCE), so stop the API first and start it again afterwards. Only a database on this
 * machine (localhost) is accepted. The connection string is never printed (it holds the password).
 */
import 'dotenv/config';
import { spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const BACKUP_DIR = path.resolve(__dirname, '../../../../insite_db_backups');
const DEFAULT_SNAPSHOT = 'insite_assurance_2026-11-30_demo-ready-demo4-wide.dump';
const PG_BIN = 'C:\\Program Files\\PostgreSQL\\18\\bin';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

/** The PostgreSQL tool on the PATH, else the PostgreSQL 18 install folder. */
function tool(name: 'psql' | 'pg_dump' | 'pg_restore'): string {
  const probe = spawnSync(name, ['--version'], { encoding: 'utf8' });
  if (!probe.error) return name;
  const fallback = path.join(PG_BIN, `${name}.exe`);
  if (fs.existsSync(fallback)) return fallback;
  return fail(`${name} not found: install the PostgreSQL client tools or add ${PG_BIN} to the PATH.`);
}

function run(command: string, args: string[], what: string) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.error) fail(`${what}: ${result.error.message}`);
  if (result.status !== 0) fail(`${what} failed (exit ${result.status}).`);
}

function database() {
  const raw = process.env.DATABASE_URL;
  if (!raw) fail('DATABASE_URL is not set in server/.env.');
  const url = new URL(raw);
  if (!LOCAL_HOSTS.has(url.hostname)) fail(`Refusing to touch a database on ${url.hostname}: only a local database is allowed.`);
  url.search = ''; // pg tools refuse Prisma's ?schema=public
  const name = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!name) fail('DATABASE_URL names no database.');
  const server = new URL(url.toString());
  server.pathname = '/postgres';
  return { url: url.toString(), serverUrl: server.toString(), name, where: `${url.hostname}:${url.port || 5432}` };
}

function snapshotPath(arg: string | undefined, fallback: string): string {
  const name = arg ?? fallback;
  if (path.isAbsolute(name) || name.includes('/') || name.includes('\\')) return path.resolve(name);
  return path.join(BACKUP_DIR, name.endsWith('.dump') ? name : `${name}.dump`);
}

async function restore(arg: string | undefined) {
  const db = database();
  const file = snapshotPath(arg, DEFAULT_SNAPSHOT);
  if (!fs.existsSync(file)) fail(`Snapshot not found: ${file}`);
  console.log(`Restoring ${path.basename(file)} into "${db.name}" on ${db.where}.`);
  console.log('The API should be stopped: its connections are closed and it must be restarted afterwards.\n');
  const quoted = `"${db.name.replace(/"/g, '""')}"`;
  run(tool('psql'), [db.serverUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-c', `DROP DATABASE IF EXISTS ${quoted} WITH (FORCE);`, '-c', `CREATE DATABASE ${quoted};`], 'Recreating the database');
  run(tool('pg_restore'), ['--no-owner', `--dbname=${db.url}`, file], 'Restoring the snapshot');

  // What the demo starts from (Demo 4), so a wrong file shows at once.
  const { prisma } = await import('../config/prisma');
  try {
    const p = await prisma.project.findFirst({ where: { codePrefix: '2026-LOT-1-BATCH-6' }, select: { id: true, constructionPhase: true, certifiedProgressPct: true } });
    if (p) {
      const [reports, openFindings, otherVisits] = await Promise.all([
        prisma.visit.count({ where: { projectId: p.id, status: 'APPROVED' } }),
        prisma.finding.count({ where: { projectId: p.id, status: 'OPEN' } }),
        prisma.visit.count({ where: { projectId: p.id, status: { not: 'APPROVED' } } }),
      ]);
      console.log(
        `\n✔ Restored. Demo 4 (LOT 1 BATCH 6): ${p.constructionPhase === 'ACTIVE_CONSTRUCTION' ? 'Execution' : p.constructionPhase}, ${Number(p.certifiedProgressPct)} %, ${reports} approved report(s), ${openFindings} open finding(s), ${otherVisits} other visit(s).`
      );
      if (reports !== 2 || openFindings !== 1 || otherVisits !== 0) console.log('  ⚠ Not the demo-start state (expected 2 approved reports, 1 open finding, no other visit): is this the right snapshot?');
    } else {
      console.log('\n✔ Restored. (No Demo 4 in this snapshot.)');
    }
  } finally {
    await prisma.$disconnect();
  }
  console.log('Next: start the API (npm run dev), sign out and back in on the phone, reload the browser tabs.\n');
}

function snapshot(args: string[]) {
  const db = database();
  const force = args.includes('--force');
  const name = args.find((a) => a !== '--force');
  const today = new Date().toISOString().slice(0, 10);
  const file = snapshotPath(name, `insite_assurance_${today}_demo.dump`);
  if (fs.existsSync(file) && !force) fail(`${file} already exists: choose another name or add --force.`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  console.log(`Snapshot of "${db.name}" on ${db.where} → ${file}`);
  run(tool('pg_dump'), ['--format=custom', '--no-owner', `--file=${file}`, db.url], 'Taking the snapshot');
  console.log(`\n✔ ${(fs.statSync(file).size / 1024 / 1024).toFixed(1)} MB written. Restore it with: npm run demo:restore -- ${path.basename(file)}\n`);
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === 'restore') void restore(rest[0]);
else if (mode === 'snapshot') snapshot(rest);
else fail('Use "restore [file]" or "snapshot [name] [--force]".');
