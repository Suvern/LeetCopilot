import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);
const root = new URL('..', import.meta.url);
const tsxBin = new URL('../node_modules/.bin/tsx', import.meta.url);
const checkVersionScript = new URL('../scripts/check-version.ts', import.meta.url);
const prepareReleaseScript = new URL('../scripts/prepare-release.ts', import.meta.url);

async function runTsxScript(scriptPath: string, args: string[] = [], env?: Record<string, string>) {
  return execFileAsync(tsxBin.pathname, [scriptPath, ...args], {
    cwd: root.pathname,
    env: {
      ...process.env,
      ...env,
    },
  });
}

async function runVersionCheck(version?: string) {
  return runTsxScript(
    checkVersionScript.pathname,
    [],
    version === undefined ? undefined : { LEETCOPILOT_RELEASE_VERSION: version },
  );
}

describe('release version scripts', () => {
  it('accepts the repository version as the expected release version', async () => {
    const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    await expect(runVersionCheck(packageJson.version)).resolves.toMatchObject({ stdout: expect.stringContaining(`Version ${packageJson.version} is consistent.`) });
  });

  it('rejects prerelease and mismatched expected versions', async () => {
    await expect(runVersionCheck('0.1.0-rc.1')).rejects.toThrow('Expected version must be a stable semver value');
    await expect(runVersionCheck('999.999.999')).rejects.toThrow('Expected version mismatch');
  });

  it('rejects invalid version arguments in prepare-release', async () => {
    await expect(runTsxScript(prepareReleaseScript.pathname, ['0.2.0-rc.1'])).rejects.toThrow('Usage: pnpm release <version>');
  });
});
