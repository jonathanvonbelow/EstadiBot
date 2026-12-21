#!/usr/bin/env node
/**
 * check-bundle-secrets.mjs — fails the build if an API key ended up in the public bundle.
 *
 * Why: until Dec 2026 the AI key was injected into the browser JS (vite `define` / VITE_*), anyone
 * could read it and it was abused. Keys now live only in server env vars read by api/*. This runs
 * after `vite build` (locally and on Vercel) and stops the deploy if that ever regresses.
 *
 * Two checks over every text file in the output dir (default: dist):
 *   1. Known key shapes: Google (AIza…), Groq (gsk_…), OpenRouter (sk-or-v1-…), Cerebras (csk-…),
 *      generic OpenAI-style (sk-…).
 *   2. The literal value of every secret env var present at build time (Vercel exposes them to the
 *      build), so a key in any format is caught too.
 * Supabase URL / anon key are public by design (protected by RLS) and are not checked.
 *
 * Usage: node scripts/check-bundle-secrets.mjs [outDir]
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const outDir = process.argv[2] || 'dist';
const TEXT_EXT = new Set(['.js', '.mjs', '.cjs', '.html', '.css', '.json', '.map', '.txt', '.md', '.svg', '.webmanifest']);

const PATTERNS = [
  ['Google/Gemini API key', /AIza[0-9A-Za-z_-]{35}/],
  ['Groq API key', /gsk_[0-9A-Za-z]{20,}/],
  ['OpenRouter API key', /sk-or-v1-[0-9a-f]{20,}/],
  ['Cerebras API key', /csk-[0-9a-z]{20,}/],
  ['OpenAI-style secret key', /\bsk-(?:proj-)?[A-Za-z0-9]{32,}/],
];

const SECRET_ENV = [
  'GEMINI_API_KEY', 'VITE_GEMINI_API_KEY', 'API_KEY', 'GROQ_API_KEY', 'CEREBRAS_API_KEY',
  'MISTRAL_API_KEY', 'OPENROUTER_API_KEY', 'DEEPSEEK_API_KEY', 'SUPABASE_SERVICE_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
];
const secretValues = SECRET_ENV
  .map((name) => [name, (process.env[name] || '').trim()])
  .filter(([, v]) => v.length >= 12);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (TEXT_EXT.has(extname(name).toLowerCase())) yield full;
  }
}

let files;
try { files = [...walk(outDir)]; } catch {
  console.error(`[check-bundle-secrets] output dir "${outDir}" not found — run the build first.`);
  process.exit(1);
}

const findings = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const [label, re] of PATTERNS) if (re.test(text)) findings.push(`${file}: looks like a ${label}`);
  for (const [name, value] of secretValues) if (text.includes(value)) findings.push(`${file}: contains the value of ${name}`);
}

if (findings.length) {
  // Never print the secret itself: only where it was found and what it looks like.
  console.error('[check-bundle-secrets] API key found in the public bundle — build stopped:');
  for (const f of findings) console.error('  - ' + f);
  console.error('Move the key to a server-only env var (no VITE_ prefix, no vite `define`) and rotate it.');
  process.exit(1);
}
console.log(`[check-bundle-secrets] OK — ${files.length} files in ${outDir}, no API keys found.`);
