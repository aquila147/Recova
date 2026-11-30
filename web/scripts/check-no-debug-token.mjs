/**
 * Builds the production bundle with a dummy reCAPTCHA key and fails if an App Check debug
 * token could have leaked into web/dist. Debug tokens are UUIDs and the bundle should hold
 * none, so any UUID fails the check, as does the exact token from the local env files.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('..', import.meta.url));
const distDir = join(webRoot, 'dist');
const envFiles = ['.env', '.env.local', '.env.development', '.env.development.local'];
const uuidPattern = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
// Libraries such as Zod embed the nil and max UUIDs in their validators; neither can be a token.
const RESERVED_UUIDS = new Set([
  '00000000-0000-0000-0000-000000000000',
  'ffffffff-ffff-ffff-ffff-ffffffffffff',
]);

function knownDebugTokens() {
  const tokens = new Set();
  const fromProcess = process.env.VITE_APPCHECK_DEBUG_TOKEN;
  if (fromProcess) tokens.add(fromProcess.trim());
  for (const file of envFiles) {
    const path = join(webRoot, file);
    if (!existsSync(path)) continue;
    const match = /^\s*VITE_APPCHECK_DEBUG_TOKEN\s*=\s*"?([^"\r\n]+)"?/m.exec(
      readFileSync(path, 'utf8'),
    );
    if (match?.[1]) tokens.add(match[1].trim());
  }
  return [...tokens];
}

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

const viteBin = join(
  dirname(createRequire(import.meta.url).resolve('vite/package.json')),
  'bin/vite.js',
);
execFileSync(process.execPath, [viteBin, 'build'], {
  cwd: webRoot,
  stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: 'dummy-site-key-for-leak-check' },
});

const tokens = knownDebugTokens();
const leaks = [];
for (const file of listFiles(distDir)) {
  const content = readFileSync(file, 'utf8');
  if (tokens.some((token) => content.includes(token))) {
    leaks.push(`${file}: contains the App Check debug token`);
  } else if (
    (content.match(uuidPattern) ?? []).some((uuid) => !RESERVED_UUIDS.has(uuid.toLowerCase()))
  ) {
    leaks.push(`${file}: contains a UUID that may be a debug token`);
  }
}

if (leaks.length > 0) {
  console.error(`Debug token leak check failed:\n${leaks.join('\n')}`);
  process.exit(1);
}
console.log(
  `Debug token leak check passed (${tokens.length} known token(s), no UUIDs in dist apart from the reserved nil/max).`,
);
