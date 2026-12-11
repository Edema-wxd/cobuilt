/**
 * Uploads the server bundles' source maps to Sentry after `next build`, so a
 * server error's stack trace shows the original source lines instead of the
 * compiled `.next/server` chunks.
 *
 * Runs only when SENTRY_AUTH_TOKEN is set, which in practice means production
 * builds on Vercel. It never fails the build: a deploy must not wait on
 * Sentry. Debug IDs are written into `.next/server` before Vercel packages the
 * functions, which is how Sentry matches an event to its source map.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const DIRECTORY = '.next/server';

if (!process.env.SENTRY_AUTH_TOKEN) {
  console.log('Sentry source maps: SENTRY_AUTH_TOKEN is not set, skipping the upload.');
  process.exit(0);
}

if (!existsSync(DIRECTORY)) {
  console.warn(`Sentry source maps: ${DIRECTORY} does not exist, skipping the upload.`);
  process.exit(0);
}

const cli = createRequire(import.meta.url).resolve('@sentry/cli/dist/bin.cjs');
const env = {
  ...process.env,
  SENTRY_ORG: process.env.SENTRY_ORG ?? 'varyn',
  SENTRY_PROJECT: process.env.SENTRY_PROJECT ?? 'cobuilt',
};

function sentry(...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { env, stdio: 'inherit' });
  return result.status === 0;
}

const ok =
  sentry('sourcemap', 'inject', DIRECTORY) &&
  sentry('sourcemap', 'upload', DIRECTORY, '--no-wait');

if (!ok) {
  console.warn('Sentry source maps: upload failed. The build continues; server stack traces stay compiled.');
}
