import {
  link,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  defaultReportOutputPath,
  InputPathError,
  parsePackageVersion,
  runCli,
} from '../src/cli';

const temporaryRoots: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryRoots
      .splice(0)
      .map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function fixture(source: string): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'ata-cli-'));
  temporaryRoots.push(root);
  await writeFile(join(root, 'example.test.ts'), source);
  return root;
}

async function config(root: string, source: string): Promise<string> {
  const path = join(root, 'ata.config.json');
  await writeFile(path, source);
  return path;
}

async function invoke(args: string[]): Promise<{
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}> {
  let stdout = '';
  let stderr = '';
  const code = await runCli(args, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
  });
  return { code, stdout, stderr };
}

describe('ata review', () => {
  it('preserves an explicit input when the report path is the same file', async () => {
    const source = "import { test } from 'vitest'; test('example', () => {});";
    const root = await fixture(source);
    const input = join(root, 'example.test.ts');

    const result = await invoke(['review', input, '--output', input]);

    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Report output conflicts with input');
    expect(await readFile(input, 'utf8')).toBe(source);
  });

  it('protects discovered inputs excluded by configuration', async () => {
    const source = "import { test } from 'vitest'; test('example', () => {});";
    const root = await fixture(source);
    const input = join(root, 'example.test.ts');
    const configPath = await config(root, '{"exclude":["example.test.ts"]}');

    const result = await invoke([
      'review',
      root,
      '--config',
      configPath,
      '--output',
      input,
    ]);

    expect(result.code).toBe(2);
    expect(await readFile(input, 'utf8')).toBe(source);
  });

  it.each(['symbolic', 'hard'] as const)(
    'protects input through a %s link',
    async (kind) => {
      const source =
        "import { test } from 'vitest'; test('example', () => {});";
      const root = await fixture(source);
      const input = join(root, 'example.test.ts');
      const output = join(root, 'report.json');
      if (kind === 'symbolic') await symlink(input, output);
      else await link(input, output);

      const result = await invoke(['review', input, '--output', output]);

      expect(result.code).toBe(2);
      expect(await readFile(input, 'utf8')).toBe(source);
      expect(await readFile(output, 'utf8')).toBe(source);
    },
  );

  it('protects an explicitly supplied configuration file', async () => {
    const root = await fixture('');
    const configPath = await config(root, '{"version":"1"}');

    const result = await invoke([
      'review',
      root,
      '--config',
      configPath,
      '--output',
      configPath,
    ]);

    expect(result.code).toBe(2);
    expect(await readFile(configPath, 'utf8')).toBe('{"version":"1"}');
  });

  it.each([
    ['--policy', { version: '1', id: 'policy', mode: 'advisory' }],
    ['--baseline', { version: '1', id: 'baseline', findings: [] }],
    [
      '--semantic-report',
      { version: '1', provider: 'offline', inferences: [] },
    ],
    [
      '--mutation-report',
      {
        version: '1',
        engine: 'stryker',
        command: 'documented command',
        threshold: { minimumScore: 90, source: 'config' },
        result: { totalMutants: 1, killed: 1, survived: 0, score: 100 },
      },
    ],
  ] as const)('protects the supplied %s file', async (option, content) => {
    const root = await fixture('');
    const path = join(root, 'evidence.json');
    const original = JSON.stringify(content);
    await writeFile(path, original);

    const result = await invoke([
      'review',
      root,
      option,
      path,
      '--output',
      path,
    ]);

    expect(result.code).toBe(2);
    expect(result.stderr).toContain('Report output conflicts with input');
    expect(await readFile(path, 'utf8')).toBe(original);
  });

  it('protects an input through a symlinked parent directory', async () => {
    const source = "test('example', () => {});";
    const root = await fixture(source);
    const alias = join(root, 'alias');
    await symlink(root, alias, 'dir');

    const result = await invoke([
      'review',
      join(root, 'example.test.ts'),
      '--output',
      join(alias, 'example.test.ts'),
    ]);

    expect(result.code).toBe(2);
    expect(await readFile(join(root, 'example.test.ts'), 'utf8')).toBe(source);
  });

  it('returns 2 for invalid input and output path values', async () => {
    const root = await fixture('');
    const input = join(root, 'example.test.ts');
    const invalidPath = join(root, 'invalid\0path');
    expect((await invoke(['review', invalidPath])).code).toBe(2);
    expect(
      (await invoke(['review', input, '--output', invalidPath])).code,
    ).toBe(2);
  });

  it.each(['file', 'directory'] as const)(
    'preserves an unrelated temporary file when writing to a %s',
    async (target) => {
      const root = await fixture('');
      const output = join(root, 'report');
      const unrelated = join(root, '.report.tmp');
      if (target === 'directory') await mkdir(output);
      else await writeFile(output, 'previous report');
      await writeFile(unrelated, 'unrelated data');

      const result = await invoke(['review', root, '--output', output]);

      expect(result.code).toBe(target === 'directory' ? 2 : 0);
      expect(await readFile(unrelated, 'utf8')).toBe('unrelated data');
      if (target === 'file')
        expect(await readFile(output, 'utf8')).not.toBe('previous report');
    },
  );

  it('uses locale-specific default HTML report paths without changing text or JSON output', () => {
    expect(defaultReportOutputPath('html', 'en', '/reports')).toBe(
      '/reports/audit.html',
    );
    expect(defaultReportOutputPath('html', 'zh-CN', '/reports')).toBe(
      '/reports/audit-zh.html',
    );
    expect(
      defaultReportOutputPath('json', 'zh-CN', '/reports'),
    ).toBeUndefined();
  });

  it('applies an explicit FAKE-only policy gate with 0, 1, and 2 exits', async () => {
    const root = await fixture('');
    const policyPath = join(root, 'gate-policy.json');
    const fakePath = join(root, 'fake-envelope.json');
    const weakPath = join(root, 'weak-envelope.json');
    const invalidPath = join(root, 'invalid-envelope.json');
    await writeFile(
      policyPath,
      JSON.stringify({
        version: '1',
        id: 'repository-static-fake-gate',
        mode: 'gate',
        blockOn: ['FAKE'],
      }),
    );
    const testCase = {
      filePath: 'example.test.ts',
      name: 'example',
      framework: 'vitest',
      type: 'unit',
      line: 1,
      source: '() => { expect(true).toBe(true); }',
      body: '{ expect(true).toBe(true); }',
    };
    const base = (classification: 'FAKE' | 'WEAK' | 'INVALID') => ({
      version: '1',
      audit: {
        tests: classification === 'INVALID' ? [] : [testCase],
        findings: [
          {
            ruleId:
              classification === 'INVALID'
                ? 'PARSER001'
                : classification === 'WEAK'
                  ? 'UT004'
                  : 'UT002',
            severity: classification === 'FAKE' ? 'CRITICAL' : 'WARNING',
            classification,
            confidence: 'HIGH',
            filePath: testCase.filePath,
            line: 1,
            message: 'Finding.',
            remediation: 'Fix it.',
          },
        ],
        summary: {
          total: 1,
          assessed: 1,
          fake: classification === 'FAKE' ? 1 : 0,
          weak: classification === 'WEAK' ? 1 : 0,
          invalid: classification === 'INVALID' ? 1 : 0,
          unassessed: 0,
          fakeTestRatio: classification === 'FAKE' ? 100 : 0,
          trustScore: classification === 'FAKE' ? 75 : 90,
        },
      },
    });
    await writeFile(fakePath, JSON.stringify(base('FAKE')));
    await writeFile(weakPath, JSON.stringify(base('WEAK')));
    await writeFile(invalidPath, JSON.stringify(base('INVALID')));

    const blocked = await invoke(['gate', policyPath, fakePath]);
    const passed = await invoke(['gate', policyPath, weakPath]);
    const invalid = await invoke(['gate', policyPath, invalidPath]);

    expect(blocked.code).toBe(1);
    expect(JSON.parse(blocked.stdout)).toMatchObject({
      mode: 'gate',
      status: 'blocked',
      reasonCodes: ['STATIC_FAKE_FINDINGS'],
    });
    expect(passed.code).toBe(0);
    expect(JSON.parse(passed.stdout)).toMatchObject({ status: 'passed' });
    expect(invalid).toMatchObject({ code: 2, stdout: '' });
    expect(invalid.stderr).toMatch(/^Error:/);
  });

  it('emits an advisory decision with exit code 0 for a valid static snapshot', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('fake', () => { expect(true).toBe(true); });",
    );
    const envelopePath = join(root, 'decision.json');
    await writeFile(
      envelopePath,
      JSON.stringify({
        version: '1',
        audit: {
          tests: [
            {
              filePath: 'example.test.ts',
              name: 'fake',
              framework: 'vitest',
              type: 'unit',
              line: 1,
              source: '() => { expect(true).toBe(true); }',
              body: '{ expect(true).toBe(true); }',
            },
          ],
          findings: [
            {
              ruleId: 'UT002',
              severity: 'CRITICAL',
              classification: 'FAKE',
              confidence: 'HIGH',
              filePath: 'example.test.ts',
              line: 1,
              message: 'The same literal appears on both sides.',
              remediation: 'Use an independent expected value.',
            },
          ],
          summary: {
            total: 1,
            assessed: 1,
            fake: 1,
            weak: 0,
            invalid: 0,
            unassessed: 0,
            fakeTestRatio: 100,
            trustScore: 75,
          },
        },
      }),
    );

    const invocation = await invoke(['decision', envelopePath]);

    expect(invocation.code).toBe(0);
    expect(invocation.stderr).toBe('');
    expect(JSON.parse(invocation.stdout)).toMatchObject({
      version: '1',
      mode: 'advisory',
      recommendation: 'attention',
      reasonCodes: ['STATIC_FAKE_FINDINGS'],
    });
  });

  it('returns 2 without partial output for an invalid decision envelope', async () => {
    const root = await fixture('');
    const envelopePath = join(root, 'decision.json');
    await writeFile(envelopePath, '{}');

    const invocation = await invoke(['decision', envelopePath]);

    expect(invocation.code).toBe(2);
    expect(invocation.stdout).toBe('');
    expect(invocation.stderr).toMatch(/^Error: Decision/);
  });

  it('reports the current package release version', async () => {
    const invocation = await invoke(['--version']);
    const manifest = JSON.parse(
      await readFile(
        resolve(import.meta.dirname, '..', 'package.json'),
        'utf8',
      ),
    ) as { version: string };

    expect(invocation.code).toBe(0);
    expect(invocation.stdout).toContain(manifest.version);
  });

  it.each([
    ['missing version', {}],
    ['empty version', { version: '  ' }],
    ['non-string version', { version: 1 }],
    ['null version', { version: null }],
  ])('rejects an invalid package manifest: %s', (_label, value) => {
    expect(() => parsePackageVersion(value)).toThrow(InputPathError);
  });

  it('keeps a matching baseline FAKE exit code and returns baseline JSON', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('fake', () => { expect(true).toBe(true); });",
    );
    const baselinePath = join(root, 'baseline.json');
    await writeFile(
      baselinePath,
      JSON.stringify({
        version: '1',
        id: 'main',
        findings: [
          {
            ruleId: 'UT002',
            filePath: 'example.test.ts',
            line: 1,
            classification: 'FAKE',
            severity: 'CRITICAL',
          },
        ],
      }),
    );
    const invocation = await invoke([
      'review',
      root,
      '--baseline',
      baselinePath,
      '--format',
      'json',
    ]);
    expect(invocation.code).toBe(1);
    expect(JSON.parse(invocation.stdout)).toMatchObject({
      baseline: { id: 'main', historicalFindingCount: 1, newFindingCount: 0 },
    });
  });

  it('returns 1 and JSON when a deterministic FAKE finding exists', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('fake', () => { expect(true).toBe(true); });",
    );

    const invocation = await invoke(['review', root, '--format', 'json']);

    expect(invocation.code).toBe(1);
    expect(invocation.stderr).toBe('');
    expect(JSON.parse(invocation.stdout)).toMatchObject({
      summary: { total: 1, fake: 1, fakeTestRatio: 100, trustScore: 75 },
      findings: [{ ruleId: 'UT002', classification: 'FAKE' }],
    });
  });

  it('returns 0 without claiming that an unflagged test is strong', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('unassessed', () => { expect(result).toBe('ready'); });",
    );

    const invocation = await invoke(['review', root]);

    expect(invocation.code).toBe(0);
    expect(invocation.stdout).toContain('UNASSESSED');
    expect(invocation.stdout).toContain('not evidence that they are STRONG');
  });

  it('applies an explicit API type without executing the fixture', async () => {
    const marker = join(tmpdir(), `ata-executed-${Date.now()}`);
    const root = await fixture(
      `import { writeFileSync } from 'node:fs'; import { expect, test } from 'vitest'; writeFileSync(${JSON.stringify(marker)}, 'executed'); test('status only', () => { expect(response.status).toBe(200); });`,
    );

    const invocation = await invoke(['review', root, '--type', 'api']);

    expect(invocation.code).toBe(0);
    expect(invocation.stdout).toContain('API001');
    await expect(
      import('node:fs/promises').then(({ access }) => access(marker)),
    ).rejects.toThrow();
  });

  it.each([
    [['review', '--type', 'integration'], 'type'],
    [['review', '--format', 'xml'], 'format'],
  ])('returns 2 for an invalid %s option', async (args, expected) => {
    const invocation = await invoke(args);

    expect(invocation.code).toBe(2);
    expect(invocation.stderr.toLowerCase()).toContain(expected);
  });

  it('validates locale before auditing the input path', async () => {
    const invocation = await invoke([
      'review',
      join(tmpdir(), 'ata-missing-before-locale-check'),
      '--locale',
      'fr',
    ]);

    expect(invocation.code).toBe(2);
    expect(invocation.stderr).toContain('Unsupported locale');
    expect(invocation.stderr).not.toContain('Input path does not exist');
  });

  it('returns 2 for a missing input path', async () => {
    const invocation = await invoke([
      'review',
      join(tmpdir(), `ata-missing-${Date.now()}`),
    ]);

    expect(invocation.code).toBe(2);
    expect(invocation.stderr).toContain('Input path');
  });

  it('returns 2 with a PARSER001 finding for invalid test source', async () => {
    const root = await fixture('const = ;');

    const invocation = await invoke(['review', root, '--format', 'json']);

    expect(invocation.code).toBe(2);
    expect(JSON.parse(invocation.stdout)).toMatchObject({
      summary: { invalid: 1 },
      findings: [{ ruleId: 'PARSER001', classification: 'INVALID' }],
    });
  });

  it('preserves INVALID exit precedence when policy accompanies PARSER001 and UT002', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('fake', () => { expect(true).toBe(true); });",
    );
    await writeFile(join(root, 'broken.test.ts'), 'const = ;');
    const policyPath = join(root, 'policy.json');
    await writeFile(
      policyPath,
      '{"version":"1","id":"local-policy","mode":"advisory","disabledRuleIds":["UT002"]}',
    );

    const invocation = await invoke([
      'review',
      root,
      '--policy',
      policyPath,
      '--format',
      'json',
    ]);

    expect(invocation.code).toBe(2);
    expect(JSON.parse(invocation.stdout)).toMatchObject({
      findings: [
        { ruleId: 'UT002', classification: 'FAKE' },
        { ruleId: 'PARSER001', classification: 'INVALID' },
      ],
      summary: { fake: 1, invalid: 1 },
      policy: {
        id: 'local-policy',
        disabledFindingCount: 1,
        activeFindingCount: 1,
      },
    });
  });

  it('attaches advisory policy while preserving a disabled static FAKE exit code', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('fake', () => { expect(true).toBe(true); });",
    );
    const policyPath = join(root, 'policy.json');
    await writeFile(
      policyPath,
      '{"version":"1","id":"local-policy","mode":"advisory","disabledRuleIds":["UT002"]}',
    );

    const invocation = await invoke([
      'review',
      root,
      '--policy',
      policyPath,
      '--format',
      'json',
    ]);

    expect(invocation.code).toBe(1);
    expect(JSON.parse(invocation.stdout)).toMatchObject({
      findings: [{ ruleId: 'UT002', classification: 'FAKE' }],
      summary: { fake: 1 },
      policy: {
        id: 'local-policy',
        disabledFindingCount: 1,
        activeFindingCount: 0,
      },
    });
  });

  it('returns 2 and a Policy error for an invalid policy', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('ok', () => { expect(value).toBe('ok'); });",
    );
    const policyPath = join(root, 'policy.json');
    await writeFile(policyPath, '{}');

    const invocation = await invoke(['review', root, '--policy', policyPath]);

    expect(invocation.code).toBe(2);
    expect(invocation.stderr).toMatch(/^Error: Policy/);
  });

  it('documents all exit codes in review help', async () => {
    const invocation = await invoke(['review', '--help']);

    expect(invocation.code).toBe(0);
    expect(invocation.stdout).toContain('0  No FAKE findings');
    expect(invocation.stdout).toContain('1  One or more FAKE findings');
    expect(invocation.stdout).toContain('2  Invalid command or input');
    expect(invocation.stdout).toContain('--policy <path>');
  });

  it('documents the exact configuration file-selection description in review help', async () => {
    const invocation = await invoke(['review', '--help']);

    expect(invocation.code).toBe(0);
    expect(invocation.stdout.replace(/\s+/g, ' ')).toContain(
      'JSON configuration file with include and exclude arrays',
    );
  });

  it('uses config excludes to restrict audited files', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('included', () => { expect(value).toBe('ok'); });",
    );
    await writeFile(
      join(root, 'ignored.test.ts'),
      "import { expect, test } from 'vitest'; test('ignored', () => { expect(true).toBe(true); });",
    );
    const configPath = await config(root, '{"exclude":["ignored.test.ts"]}');

    const invocation = await invoke(['review', root, '--config', configPath]);

    expect(invocation.code).toBe(0);
    expect(invocation.stdout).not.toContain('ignored');
  });

  it('uses config includes as an explicit source allow-list', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('included', () => { expect(value).toBe('ok'); });",
    );
    await writeFile(
      join(root, 'second.test.ts'),
      "import { expect, test } from 'vitest'; test('fake', () => { expect(true).toBe(true); });",
    );
    const configPath = await config(root, '{"include":["example.test.ts"]}');

    const invocation = await invoke(['review', root, '--config', configPath]);

    expect(invocation.code).toBe(0);
    expect(invocation.stdout).not.toContain('fake');
  });

  it('validates optional OpenAI provider configuration without reading a key', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('ok', () => { expect(value).toBe('ok'); });",
    );
    const configPath = await config(
      root,
      '{"semanticProvider":{"kind":"openai","apiKeyEnv":"OPENAI_API_KEY","model":"gpt-5"}}',
    );
    expect((await invoke(['review', root, '--config', configPath])).code).toBe(
      0,
    );
  });

  it('attaches a semantic report without changing static exit semantics', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('unassessed', () => { expect(value).toBe('ok'); });",
    );
    const report = join(root, 'semantic.json');
    await writeFile(
      report,
      '{"version":"1","provider":"offline","inferences":[{"filePath":"example.test.ts","line":1,"confidence":"LOW","summary":"Missing domain context."}]}',
    );

    const invocation = await invoke([
      'review',
      root,
      '--semantic-report',
      report,
      '--format',
      'json',
    ]);

    expect(invocation.code).toBe(0);
    expect(JSON.parse(invocation.stdout)).toMatchObject({
      summary: { unassessed: 1 },
      semantic: {
        provider: 'offline',
        inferences: [{ summary: 'Missing domain context.' }],
      },
    });
  });

  it('prints the absolute output path when requested without polluting report stdout', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('ok', () => { expect(value).toBe('ok'); });",
    );
    const output = join(root, 'audit.html');

    const invocation = await invoke([
      'review',
      root,
      '--format',
      'html',
      '--output',
      output,
      '--print-output-path',
    ]);

    expect(invocation.code).toBe(0);
    expect(invocation.stdout).toBe('');
    expect(invocation.stderr).toContain(`Report written to: ${output}`);
  });

  it.each(['{', ''])(
    'returns 2 for an invalid semantic report (%j)',
    async (source) => {
      const root = await fixture(
        "import { expect, test } from 'vitest'; test('ok', () => { expect(value).toBe('ok'); });",
      );
      const report = join(root, 'semantic.json');
      if (source) await writeFile(report, source);

      const invocation = await invoke([
        'review',
        root,
        '--semantic-report',
        report,
      ]);

      expect(invocation.code).toBe(2);
      expect(invocation.stderr).toContain('Semantic report');
    },
  );

  it('attaches mutation evidence without changing static exit semantics', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('unassessed', () => { expect(value).toBe('ok'); });",
    );
    const report = join(root, 'mutation.json');
    await writeFile(
      report,
      '{"version":"1","engine":"stryker","command":"npx stryker run","threshold":{"minimumScore":90,"source":"stryker.conf.json: thresholds.high"},"result":{"totalMutants":10,"killed":8,"survived":2,"score":80}}',
    );

    const invocation = await invoke([
      'review',
      root,
      '--mutation-report',
      report,
      '--format',
      'json',
    ]);

    expect(invocation.code).toBe(0);
    expect(JSON.parse(invocation.stdout)).toMatchObject({
      summary: { unassessed: 1, fake: 0 },
      mutation: {
        engine: 'stryker',
        meetsThreshold: false,
        result: { score: 80 },
      },
    });
  });

  it('returns 2 for an invalid mutation report', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('ok', () => { expect(value).toBe('ok'); });",
    );
    const report = join(root, 'mutation.json');
    await writeFile(report, '{}');

    const invocation = await invoke([
      'review',
      root,
      '--mutation-report',
      report,
    ]);

    expect(invocation.code).toBe(2);
    expect(invocation.stderr).toContain('Mutation report');
  });

  it.each(['{', ''])(
    'returns 2 for an unreadable mutation report (%j)',
    async (source) => {
      const root = await fixture(
        "import { expect, test } from 'vitest'; test('ok', () => { expect(value).toBe('ok'); });",
      );
      const report = join(root, 'mutation.json');
      if (source) await writeFile(report, source);

      const invocation = await invoke([
        'review',
        root,
        '--mutation-report',
        report,
      ]);

      expect(invocation.code).toBe(2);
      expect(invocation.stderr).toContain('Mutation report cannot be read');
    },
  );

  it('never executes the command recorded in mutation evidence', async () => {
    const root = await fixture(
      "import { expect, test } from 'vitest'; test('fake', () => { expect(true).toBe(true); });",
    );
    const marker = join(root, 'mutation-command-executed');
    const report = join(root, 'mutation.json');
    await writeFile(
      report,
      JSON.stringify({
        version: '1',
        engine: 'generic',
        command: `node -e "require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'executed')"`,
        threshold: { minimumScore: 80, source: 'policy.json' },
        result: { totalMutants: 10, killed: 8, survived: 2, score: 80 },
      }),
    );

    const invocation = await invoke([
      'review',
      root,
      '--mutation-report',
      report,
    ]);

    expect(invocation.code).toBe(1);
    await expect(
      import('node:fs/promises').then(({ access }) => access(marker)),
    ).rejects.toThrow();
  });
});
