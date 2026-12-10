// The single quality gate: everything CI checks, in order, stopping at the first failure.
import { spawnSync } from 'node:child_process';

const steps = [
  ['Lint', 'npm run lint'],
  ['Format', 'npm run format:check'],
  ['Types', 'npm run typecheck'],
  ['Unit and API tests', 'npm test'],
  ['Production build', 'npm run build'],
];

if (process.argv.includes('--e2e')) steps.push(['End-to-end tests', 'npm run e2e']);

const started = Date.now();
for (const [name, command] of steps) {
  console.log(`\n▶ ${name}: ${command}`);
  const { status } = spawnSync(command, { stdio: 'inherit', shell: true });
  if (status !== 0) {
    console.error(`\n✖ ${name} failed.`);
    process.exit(status ?? 1);
  }
}
console.log(`\n✔ All checks passed in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
