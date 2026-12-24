import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { ResolvedEnvironment } from './config.ts';
import { packageServer, serverModeConfig } from './server-build.ts';

const prod: ResolvedEnvironment = { name: 'prod', siteUrl: 'https://example.com', apiUrl: 'https://api.example.com', base: '/', indexable: true };

describe('serverModeConfig', () => {
  it('renders on request and trusts https for the site hostname only', async () => {
    const config = await serverModeConfig({ session: undefined }, prod);
    expect(config.output).toBe('server');
    expect(config.adapter.name).toBe('@astrojs/node');
    expect(config.security).toEqual({ allowedDomains: [{ hostname: 'example.com', protocol: 'https' }] });
  });

  it('turns sessions off unless the site chose a driver', async () => {
    expect(await serverModeConfig({ session: undefined }, prod)).toHaveProperty('session', false);
    const session = { driver: { entrypoint: 'my-driver' } } as never;
    expect(await serverModeConfig({ session }, prod)).not.toHaveProperty('session');
  });
});

describe('packageServer', () => {
  let dir: string;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('copies the build with a start script and clears old files', async () => {
    dir = mkdtempSync(join(tmpdir(), 'package-server-'));
    for (const d of ['server', 'client', 'lambda']) mkdirSync(join(dir, d));
    writeFileSync(join(dir, 'server/entry.mjs'), '');
    writeFileSync(join(dir, 'client/favicon.svg'), '');
    writeFileSync(join(dir, 'lambda/old.txt'), '');

    await packageServer(pathToFileURL(`${dir}/`));

    expect(existsSync(join(dir, 'lambda/server/entry.mjs'))).toBe(true);
    expect(existsSync(join(dir, 'lambda/client/favicon.svg'))).toBe(true);
    expect(existsSync(join(dir, 'lambda/old.txt'))).toBe(false);
    expect(statSync(join(dir, 'lambda/run.sh')).mode & 0o111).toBe(0o111);
    expect(readFileSync(join(dir, 'lambda/run.sh'), 'utf8')).toContain('exec node server/entry.mjs');
  });
});
