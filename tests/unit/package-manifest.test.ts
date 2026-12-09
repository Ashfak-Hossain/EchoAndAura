import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

interface Manifest {
  version: string;
  license?: string;
  engines?: Record<string, string>;
  devEngines?: { runtime?: { name: string; version: string; onFail?: string } };
  packageManager?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Manifest;
const app = read('package.json');
const docs = read('docs-site/package.json');
const workspace = parse(readFileSync('pnpm-workspace.yaml', 'utf8')) as Record<string, unknown>;

// CLAUDE.md: "Pin dependency versions exactly. No ^ ranges."
describe('the package manifests', () => {
  it('pin every dependency to an exact version', () => {
    for (const manifest of [app, docs]) {
      const ranged = Object.entries({
        ...manifest.dependencies,
        ...manifest.devDependencies,
      }).filter(([, version]) => !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version));
      expect(ranged).toEqual([]);
    }
  });

  it('keep the pnpm settings where pnpm 11 reads them, not in .npmrc', () => {
    // pnpm 11 reads only auth and registry settings from .npmrc; anything
    // else there is silently ignored, which is how save-exact once stopped working.
    expect(workspace).toMatchObject({
      saveExact: true,
      engineStrict: true,
      strictPeerDependencies: false,
    });
    expect(existsSync('.npmrc')).toBe(false);
  });

  it('require the Node in .nvmrc and the pnpm in packageManager', () => {
    const node = readFileSync('.nvmrc', 'utf8').trim();
    const pnpmMajor = /^pnpm@(\d+)\./.exec(app.packageManager ?? '')?.[1];
    // devEngines is what holds people to .nvmrc's Node: pnpm refuses
    // install and run outside it (ADR-076).
    expect(app.devEngines).toEqual({
      runtime: { name: 'node', version: `>=${node} <${Number(node) + 1}`, onFail: 'error' },
    });
    // engines stays wide enough for Dependabot's npm updater, which runs
    // Node 24 and refuses a project whose engines exclude it (ADR-076).
    expect(app.engines).toEqual({
      node: `>=24 <${Number(node) + 1}`,
      pnpm: `>=${pnpmMajor} <${Number(pnpmMajor) + 1}`,
    });
  });

  // ADR-091: all rights reserved, said the same way wherever a tool or a
  // reader looks for it. The AGPL text and its brand file must not come back.
  it('declare the code unlicensed, as LICENSE and both images do', () => {
    expect(app.license).toBe('UNLICENSED');
    expect(docs.license).toBe('UNLICENSED');

    const licence = readFileSync('LICENSE', 'utf8');
    const flat = licence.replace(/\s+/g, ' ');
    expect(flat).toContain('All rights reserved.');
    expect(flat).toContain('Reading it grants no licence.');
    // ADR-092: the holder trades as Ryyvex, and permission is asked there.
    expect(licence.split('\n')[0]).toMatch(/^Copyright \(c\) 2026 Raj Sr, trading as Ryyvex\b/);
    expect(flat).toContain('Questions about permission: support@ryyvex.org');
    // A short notice, not a licence text: the AGPL alone is 661 lines.
    expect(licence.split('\n').length).toBeLessThan(60);
    expect(licence).not.toMatch(/GNU (Affero )?General Public License\s+Version/i);
    expect(existsSync('TRADEMARKS.md')).toBe(false);

    // The brand files it names must still exist.
    const named = [...licence.matchAll(/\b(?:src|docs|scripts|public)\/[\w./-]+\.\w+/g)].map(
      (m) => m[0],
    );
    expect(named).toContain('src/lib/brand/marks.ts');
    for (const path of named) expect(existsSync(path), path).toBe(true);

    const stages = readFileSync('Dockerfile', 'utf8').split(/^FROM /m);
    for (const name of ['web', 'worker']) {
      const stage = stages.find((s) => s.split('\n')[0]?.endsWith(` AS ${name}`)) ?? '';
      expect(stage.match(/^LABEL org\.opencontainers\.image\.licenses=.*$/gm), name).toEqual([
        'LABEL org.opencontainers.image.licenses=LicenseRef-Proprietary',
      ]);
      expect(stage, name).toContain('COPY LICENSE ./\n');
    }
  });
});
