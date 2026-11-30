// The "No release-command placeholder guard" step of ci.yml and ci-linux.yml, run as written (the `run:` block is cut out of
// the workflow and handed to bash) against the real tree and against throwaway trees with a planted file. The step once
// passed on every tree: a scanned folder was missing, grep exited 2, and `if grep ...` read that as "no hit".
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STEP_NAME = 'No release-command placeholder guard';
const SCANNED = ['.github', 'package.json', 'bin', 'scripts', 'tools'];
const TERMS = [
  ['npm', ' ', 'publish'].join(''),
  ['NPM', '_TOKEN'].join(''),
  ['NODE', '_AUTH', '_TOKEN'].join(''),
  ['git', ' push'].join(''),
  ['git', ' tag'].join(''),
  ['--access', ' public'].join(''),
];

function stepBlock(workflow) {
  const lines = readFileSync(join(ROOT, '.github', 'workflows', workflow), 'utf8').split('\n');
  const start = lines.findIndex((line) => line.includes(`name: ${STEP_NAME}`));
  assert.ok(start >= 0, `${workflow} has no step named "${STEP_NAME}"`);
  const run = lines.findIndex((line, index) => index > start && /^\s+run: \|\s*$/u.test(line));
  assert.ok(run > start, `${workflow}: the step has no run: | block`);
  const indent = lines[run + 1].match(/^ */u)[0].length;
  const body = [];
  for (let index = run + 1; index < lines.length && (lines[index] === '' || lines[index].startsWith(' '.repeat(indent))); index += 1) {
    body.push(lines[index].slice(indent));
  }
  return body.join('\n');
}

function runStep(cwd) {
  const result = spawnSync('bash', ['-c', stepBlock('ci.yml')], { cwd, encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

// A tree that holds every scanned path and nothing the step would flag.
function cleanTree() {
  const root = mkdtempSync(join(tmpdir(), 'litclaude-guard-'));
  mkdirSync(join(root, '.github', 'workflows'), { recursive: true });
  for (const folder of ['bin', 'scripts', 'tools', 'test', 'plugins']) mkdirSync(join(root, folder));
  writeFileSync(join(root, 'package.json'), '{}\n');
  writeFileSync(join(root, '.github', 'workflows', 'ci.yml'), 'name: ci\n');
  writeFileSync(join(root, 'tools', 'a.mjs'), 'export const a = 1;\n');
  return root;
}

function withTree(body) {
  const root = cleanTree();
  try {
    return body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

describe('release-command placeholder guard (the workflow step, run as written)', () => {
  it('passes on this tree and prints the pass line', () => {
    const { status, output } = runStep(ROOT);
    assert.equal(status, 0, output.slice(0, 2000));
    assert.match(output, /release-command placeholder guard passed/u);
  });

  it('passes on a clean throwaway tree', () => {
    withTree((root) => {
      const { status, output } = runStep(root);
      assert.equal(status, 0, output);
    });
  });

  for (const term of TERMS) {
    it(`fails on a planted "${term}" in tools/, and names the file`, () => {
      withTree((root) => {
        writeFileSync(join(root, 'tools', 'planted.mjs'), `// run ${term} now\n`);
        const { status, output } = runStep(root);
        assert.equal(status, 1, output);
        assert.match(output, /tools\/planted\.mjs:1:/u);
        assert.match(output, /release-command placeholder guard failed/u);
      });
    });
  }

  it('fails on a planted term in each other scanned place', () => {
    for (const where of [['.github', 'workflows', 'x.yml'], ['bin', 'x.js'], ['scripts', 'x.mjs']]) {
      withTree((root) => {
        writeFileSync(join(root, ...where), `echo ${TERMS[0]}\n`);
        assert.equal(runStep(root).status, 1, where.join('/'));
      });
    }
    withTree((root) => {
      writeFileSync(join(root, 'package.json'), `{"scripts":{"x":"${TERMS[3]}"}}\n`);
      assert.equal(runStep(root).status, 1, 'package.json');
    });
  });

  it('fails when a scanned path is missing, instead of passing on grep exit 2', () => {
    for (const missing of SCANNED) {
      withTree((root) => {
        rmSync(join(root, missing), { recursive: true, force: true });
        const { status, output } = runStep(root);
        assert.equal(status, 1, `${missing} missing: ${output}`);
        assert.match(output, new RegExp(`scanned path missing: ${missing.replace('.', '\\.')}`, 'u'));
      });
    }
  });

  it('fails when grep itself cannot read a file (exit 2 is an error, not "no hit")', { skip: process.getuid?.() === 0 || process.platform === 'win32' }, () => {
    withTree((root) => {
      const unreadable = join(root, 'tools', 'locked.mjs');
      writeFileSync(unreadable, 'x\n');
      chmodSync(unreadable, 0o000);
      const { status, output } = runStep(root);
      chmodSync(unreadable, 0o644);
      assert.equal(status, 1, output);
      assert.match(output, /grep failed with exit 2/u);
    });
  });

  it('leaves prose, skills and tests outside its scope: a term under test/ or plugins/ does not fail it', () => {
    withTree((root) => {
      mkdirSync(join(root, 'plugins', 'p', 'skills'), { recursive: true });
      writeFileSync(join(root, 'test', 'fixture.test.mjs'), `// ${TERMS[3]}\n`);
      writeFileSync(join(root, 'plugins', 'p', 'skills', 'SKILL.md'), `Do not run ${TERMS[0]} yourself.\n`);
      const { status, output } = runStep(root);
      assert.equal(status, 0, output);
    });
  });

  it('ci.yml and ci-linux.yml carry the same step, and it scans exactly the folders this test names', () => {
    const block = stepBlock('ci.yml');
    assert.equal(stepBlock('ci-linux.yml'), block);
    assert.match(block, new RegExp(`paths=\\(${SCANNED.map((path) => path.replace('.', '\\.')).join(' ')}\\)`, 'u'));
  });
});
