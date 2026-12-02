// Blocking npm audit gate with a narrow, expiring allowlist.
//
// Usage: npm audit --json | node scripts/npm-audit-check.mjs
// Exit 0: no high/critical findings outside audit-allowlist.json.
// Exit 1: unknown high/critical, expired exception, or unreadable input.
//
// Moderate/low findings are reported but never block (triaged separately).
// Never weaken this to `|| echo`: add a documented, expiring entry instead.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

let auditRaw = '';
process.stdin.setEncoding('utf8');
for await (const chunk of process.stdin) {
  auditRaw += chunk;
}

let audit;
try {
  audit = JSON.parse(auditRaw);
} catch {
  console.error('npm-audit-check: could not parse `npm audit --json` output');
  process.exit(1);
}

if (audit == null || typeof audit !== 'object' || audit.error != null || audit.vulnerabilities == null) {
  console.error('npm-audit-check: npm audit returned an error or incomplete payload');
  process.exit(1);
}

let allowlist;
try {
  allowlist = JSON.parse(readFileSync(join(root, 'audit-allowlist.json'), 'utf8'));
} catch {
  console.error('npm-audit-check: could not read audit-allowlist.json');
  process.exit(1);
}

const now = new Date();
const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
const allowed = new Map();
for (const entry of allowlist.allow ?? []) {
  const expiry = new Date(`${entry.expires}T00:00:00Z`);
  if (Number.isNaN(expiry.getTime())) {
    console.error(`npm-audit-check: bad expiry for ${entry.advisory}`);
    process.exit(1);
  }
  if (expiry.getTime() < todayUtc) {
    console.error(
      `npm-audit-check: EXPIRED exception ${entry.advisory} (${entry.package}) expired ${entry.expires} — re-triage now`,
    );
    process.exit(1);
  }
  allowed.set(entry.advisory, entry);
}

const vulns = audit.vulnerabilities ?? {};
let blocking = 0;
let info = 0;
for (const [name, details] of Object.entries(vulns)) {
  const severity = String(details.severity ?? '').toLowerCase();
  const urls = [...new Set((details.via ?? []).filter((v) => typeof v === 'object').map((v) => v.url))];
  if (severity === 'high' || severity === 'critical') {
    for (const url of urls) {
      const id = String(url).split('/').pop() ?? url;
      const entry = allowed.get(id);
      if (entry == null || entry.package !== name) {
        console.error(`BLOCKING ${severity} ${name}: ${url}`);
        blocking += 1;
      } else {
        console.log(`allowed ${severity} ${name} ${id} (expires ${entry.expires}): ${entry.reason}`);
      }
    }
  } else {
    info += 1;
  }
}

if (blocking > 0) {
  console.error(`npm-audit-check: ${blocking} non-allowlisted high/critical finding(s) — failing`);
  process.exit(1);
}
console.log(`npm-audit-check: clean (${info} moderate/low package(s) noted, non-blocking)`);
