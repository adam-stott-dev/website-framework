// Runs the built Lambda package the way Lambda does: from a directory of its
// own, through run.sh. It's copied out of the repo first, so an import that
// isn't in the package fails here instead of being found in node_modules.
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'site-lambda-'));
cpSync(fileURLToPath(new URL('../web/dist/lambda/', import.meta.url)), dir, { recursive: true });

const server = spawn(join(dir, 'run.sh'), { stdio: 'inherit', env: { ...process.env, PORT: process.env.PORT ?? '4321', HOST: 'localhost' } });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
server.on('exit', (code) => {
  rmSync(dir, { recursive: true, force: true });
  process.exit(code ?? 0);
});
