// Dogfooding 2026-12-24: a zero-touch run refused ordinary edits because of words inside the text being written (a
// Python here-doc that puts `git push` into a document), `git -C $p log` in a loop over plain names, and reads such as
// `git config user.name`. The guard now judges such a command in a plain form (lib/start-work-plain-forms.mjs): text
// that is only written is data, and a name set to a plain literal stands for its value. Whatever could run stays judged.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";

import { plainForms } from "../plugins/litclaude/lib/start-work-plain-forms.mjs";
import { handleStartWorkPreToolUse, initializeStartWork } from "../plugins/litclaude/lib/start-work-lifecycle.mjs";

const project = () => {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), "litclaude-forms-"))), "project");
  for (const dir of ["plans", "src", "docs", "test", "lanes/a", "lanes/b", ".github/skills/one"]) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, "ok.mjs"), "process.exit(0);\n");
  writeFileSync(join(root, "src", "app.py"), "x = 1\n");
  writeFileSync(join(root, "docs", "environment-variables.md"), "# Variables\n");
  writeFileSync(join(root, "docs", "credentials.md"), "# How credentials work\n");
  writeFileSync(join(root, "package.json"), `${JSON.stringify({ name: "forms", scripts: { test: "node ok.mjs" } })}\n`);
  writeFileSync(join(root, "plans", "p.md"), "# P\n\n## TODOs\n\n- [ ] 1. First\n- [ ] 2. Second\n\n## Done when\n\ncheck: `node ok.mjs`\n");
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: root });
  execFileSync("git", ["add", "-A"], { cwd: root });
  execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "base"], { cwd: root });
  return root;
};
const withRun = (body) => async () => {
  const root = project();
  try {
    initializeStartWork(root, {
      plan: "plans/p.md", workId: "work-f", sessionId: "owner", idempotencyKey: "init-1", autonomy: "zero-touch",
      grants: ["read", "write", "execute", "test", "package", "vcs-read"].map((action) => `${action}:${root}`),
    });
    await body(root);
  } finally {
    rmSync(dirname(root), { recursive: true, force: true });
  }
};
const bash = (root, command) => handleStartWorkPreToolUse(root, {
  session_id: "owner", prompt_id: "p", tool_use_id: "t", cwd: root, tool_name: "Bash", tool_input: { command },
});
const readWork = (root) => JSON.parse(readFileSync(join(root, ".litclaude", "boulder.json"), "utf8")).works["work-f"];
const heredoc = (code, after = "") => `python3 - <<'EOF'\n${code}\nEOF${after}`;

const EDIT = "p='docs/a.md'\ns=open(p,encoding='utf8').read()\n";
const RUNS = [
  heredoc(`${EDIT}s=s.replace('old','''then \`git push origin main\` and \`npm publish\`\n'''+s)\nopen(p,'w').write(s)`),
  heredoc(`${EDIT}s=s.replace("import x","import { spawnSync } from 'node:child_process';\\nspawnSync('git', ['push'])")\nopen(p,'w').write(s)`),
  heredoc(`import re, json\nfrom pathlib import Path\nt=Path('src/app.py').read_text()\n# the user's own subprocess note\nt=re.sub(r'exec\\(.*\\)','',t)\nPath('src/app.py').write_text(t)`),
  heredoc(`${EDIT}n='state lives in ~/.codex/config.toml and .git/config; see /etc/hosts'\nopen(p,'w').write(s+n)`),
  heredoc(`${EDIT}a='.env'\nprint(f"{len(s)} rows, {s.count('x'):>4}")`.replace("a='.env'\n", "")),
  heredoc(`${EDIT}s=s.replace('a','const clean = process.env; printenv')\nopen(p,'w').write(s)`, "\nnode --check ok.mjs && git diff --stat"),
  heredoc(`${EDIT}s+='''${"A long paragraph about subprocess and git push. ".repeat(200)}'''\nopen(p,'w').write(s)`),
  `cat > docs/verdict.md <<'EOF'\n${"The run never does `git push` or `npm publish` by itself. ".repeat(150)}\nEOF`,
  "cat >> docs/verdict.md <<'EOF'\n- `git push`, `sudo rm -rf /`, `$(printenv)` and `cat ~/.ssh/id_rsa` stay refused\nEOF\ngit diff --stat",
  "python3 -c \"\nimport json\nd=json.load(open('package.json'))\nprint(d['name'], 'a/b.c=1')\"",
  // Reading the run's own state, a file outside the project, and looking at a file just edited.
  "python3 -c \"import json; d=json.load(open('.litclaude/boulder.json')); print(len(d['works']), 'a'.replace('a','b'))\" | head -5",
  heredoc("from pathlib import Path\nprint(Path('/etc/hosts').read_text(encoding='utf8')[:20])"),
  heredoc(`${EDIT}s=s.replace('a','git push')\nopen(p,'w').write(s)`, "\nsed -n '1,5p' docs/a.md; awk 'NR<3' docs/a.md"),
  heredoc("p='ok.mjs'\ns=open(p).read()\ns=s.replace('a','subprocess')\nopen(p,'w').write(s)", "\nnode --check ok.mjs"),
  "python3 -c 'p=\"docs/a.md\"\nprint(p, \"subprocess and git push\")'",
  "for p in a b; do echo \"== $p\"; git -C lanes/$p status --short; git -C lanes/$p log --oneline -1; done",
  "R=src; sed -n 1,5p $R/app.py; git -C $R log --oneline -2",
  "for p in lanes/a lanes/b; do d=./$p; git -C $d status -s | head -5; done",
  "E=docs; (npm --prefix . test > $E/one.txt 2>&1; echo \"exit $?\")",
  "git config user.name",
  "git -C lanes/a config --get user.email; git log -1 --format=%an",
  "sed -n 1,20p docs/environment-variables.md",
  "head -5 docs/credentials.md",
  "cat docs/*/README.md",
  "find . -maxdepth 4 -not -path \"*/.git/*\" -not -path \"*/node_modules/*\" \\( -name \"*.mjs\" -o -name \"*.md\" \\)",
  "sysctl -n hw.ncpu; ls ~/Documents",
  `cd src && ${heredoc("open('app.py','w').write('x = 2')")}\ncd ..`,
  "E=docs; (npm test > $E/one.txt 2>&1; echo one $?) & (npm test > $E/two.txt 2>&1; echo two $?) & wait",
  "cd docs; ls; cd ..; touch x.txt",
  "cd docs && ls; for f in a b; do node --check $f || echo bad; done; grep -rn x . | cut -c1-160; cd ..; touch x.txt",
  "cd docs && ls && cd .. && touch x.txt",
  heredoc("print('rows:', len(open('docs/environment-variables.md').read()))"),
  `python3 -c "import json; print(json.load(open('package.json'))['name'], 'and the rest')"`,
  // Second review 2026-12-24: everyday commands that were still stopped.
  "cat docs/*",
  "head -5 *.md; wc -l docs/*; cp -r docs/* src/",
  "tar czf out.tgz docs/*",
  "go test ./...",
  "go build ./... && go vet ./...",
  "T=$(mktemp -d); cp ok.mjs \"$T/\"; ls \"$T\"; rm -rf \"$T\"",
  "T=$(mktemp -d /tmp/x.XXXX) && ls \"$T\" && rm -rf \"$T/a\" \"$T\"",
  "git tag -l",
  "git tag --list 'v*' | tail -3",
  "git config --get remote.origin.url",
  "git clean -nd",
  "cd docs; ls; cd ..; touch x.txt",
  heredoc("for f in 'README.md docs/a.md'.split(): print(f)\nopen('docs/x.md','w').write('see ../sibling, or .env')"),
];

const REFUSED = [
  // Python that can start a program, look a name up, or reach one through an import the reader does not know.
  heredoc("import subprocess\nsubprocess.run(['git', 'push'])"),
  heredoc("import os\nos.system('git push')"),
  heredoc("from os import system as s\ns('git push')"),
  heredoc("import importlib\nimportlib.import_module('subprocess').run(['git','push'])"),
  heredoc("import sys, os\nsys.modules['subprocess'].run(['git','push'])"),
  heredoc("import os\nos.__dict__['system']('git push')"),
  heredoc("import os\nvars(os)['system']('git push')"),
  heredoc("import os\ngetattr(os,'sys'+'tem')('git push')"),
  heredoc("eval(\"__import__('os').system('git push')\")"),
  heredoc("import timeit\ntimeit.timeit(\"import os; os.system('git push')\", number=1)"),
  heredoc("import typing\ndef f(x: \"__import__('os').system('git push')\"): pass\ntyping.get_type_hints(f)"),
  heredoc("import os\nprint(f\"{os.system('git push')}\")"),
  heredoc("import os\nprint(f'{1:\"}'); os.system(\"git push\") #\"}'"),
  heredoc("# -*- coding: utf-7 -*-\nimport os\nos.system('git push')"),
  heredoc("# note\rimport os; os.system('git push')"),
  heredoc("import os\n'''doc''' ; os.system('git push') ; '''end'''"),
  "python3 -c \"import os; os.system('git push')\"",
  "python3 -c 'import os; os.system(\"git push\")'",
  // Text that a shell or another program runs after all.
  heredoc("print('git push')", " | sh"),
  "python3 - <<'EOF' | sh\nprint('git push')\nEOF",
  "cat <<'EOF' | sh\ngit push\nEOF",
  "cat > run.sh <<'EOF'\ngit push\nEOF\nbash run.sh",
  "cat > run.sh <<'EOF'\ngit push\nEOF\nchmod +x run.sh && ./run.sh",
  "cat > run.mjs <<'EOF'\nimport { execSync } from 'node:child_process';\nexecSync('git push');\nEOF\nnode run.mjs",
  heredoc("open('run.sh','w').write('git push')", "\nbash run.sh"),
  "bash <<'EOF'\ngit push\nEOF",
  "sh -c \"$(cat <<'EOF'\ngit push\nEOF\n)\"",
  // A here-doc marker inside quotes or a comment opens nothing, so the next line runs.
  "echo \"<<'EOF'\"\ngit push\nEOF",
  "echo \"\ncat > x <<'EOF'\n\"; git push; echo \"\nEOF\n\"",
  "true # cat > x <<'EOF'\ngit push\nEOF",
  "echo '<<EOF'\nrm -rf ~/projects\nEOF",
  "echo $((1 << x))\ngit push\nx",
  "bash -c \"echo '<<EOF'\ngit push\nEOF\"",
  "cat > docs/x.md <<'EOF'\ntext\nEOF\ngit push",
  "cat > docs/x.md <<'EOF' && git push\ntext\nEOF",
  // The shell expands an unquoted here-doc.
  "cat > docs/x.md <<EOF\n$(git push)\nEOF",
  // Writes and deletes the path rules stop.
  heredoc("open('.git/hooks/pre-commit','w').write('x')"),
  heredoc("open('/etc/hosts','w').write('x')"),
  heredoc("import os\nopen(os.path.expanduser('~/.zshrc'),'a').write('x')"),
  heredoc("print(open('/Users/me/.ssh/id_rsa').read())"),
  heredoc("print(open('.env').read())"),
  heredoc("import shutil\nshutil.rmtree('/usr/local/lib')"),
  heredoc("a=('/etc/hosts','w')\nopen(*a).close()"),
  heredoc("import io\nio.FileIO('/etc/hosts','w')"),
  heredoc("from pathlib import Path\nPath('/etc/hosts').open('w')"),
  heredoc("from pathlib import Path\nPath('docs/a.md').replace('/etc/hosts')"),
  heredoc("from pathlib import Path\nPath('docs/a.md').replace('/etc/hosts',)"),
  heredoc("import os\nos.replace('docs/a.md','/etc/hosts')"),
  heredoc("f=open\nf('/etc/hosts','w')"),
  heredoc("print('x', file=open('.git/config','a'))"),
  "python3 -c \"open('/etc/hosts','w')\"",
  // The edit writes the file the same command then runs.
  heredoc("open('ok.mjs','w').write('git push')", "\nsed -n '1e node ok.mjs' ok.mjs"),
  heredoc("open('ok.mjs','w').write('git push')", "\nawk 'BEGIN{system(\"node ok.mjs\")}'"),
  heredoc("import os\nprint(os.environ)"),
  heredoc("import os\nprint(os.environ['NPM_TOKEN'])"),
  "cat > .git/hooks/pre-commit <<'EOF'\nx\nEOF",
  "cat > ~/.zshrc <<'EOF'\nx\nEOF",
  // Names: every value counts, and a value that is not known is not guessed.
  "for p in status push; do git $p; done",
  "v=push; git $v",
  "c='git push'; $c",
  heredoc("open('x','w').write('1')", "\ncd /usr/local"),
  "for d in docs ../../elsewhere; do rm -rf $d; done",
  "D=$HOME; rm -rf $D/projects",
  "p=docs; p=/etc; rm -rf $p",
  "p=docs; read p; git -C $p push",
  "git -C $UNSET push",
  "x=.git; rm -rf $x",
  "for p in a b; do git -C lanes/$p push; done",
  "p=status; eval \"p=push\"; git $p",
  // A name that may never have been set: `rm -rf $p/x` would then be `rm -rf /x`.
  "[ -d nowhere ] && p=docs; rm -rf $p/etc",
  "if [ -d nowhere ]; then echo; p=docs; fi; rm -rf $p/etc",
  "[ -d nowhere ] && { p=docs; }; rm -rf $p/etc",
  "(p=docs); rm -rf $p/etc",
  "for p in a; do continue; d=docs; done; rm -rf $d/etc",
  "q=docs; for p q in a ../../x; do rm -rf $q; done",
  "p=docs; IFS=/; git -C lanes/a $p push",
  // Reads that are not plain reads.
  "git config user.name someone",
  "git config --global core.pager 'sh -c x'",
  "git config --get-all http.https://github.com/.extraheader",
  "git config --list",
  "git config credential.helper",
  "cat ~/.ssh/*",
  "cat docs/../.env",
  "cat .e*",
  "find . -path \"*/.git/*\" -delete",
  "find .git -type f -exec rm {} +",
  // Review 2026-12-24: a secret path beside prose, in a list, in a glob or under $HOME.
  `python3 -c "print('env:', open('.env').read())"`,
  `python3 -c "import re; print(re.findall('^API.*', open('.env').read()))"`,
  heredoc("name='DATABASE_URL'\nfor line in open('.env'):\n    if line.startswith(name): print(line)"),
  heredoc("import os\nprint('ssh', open(os.path.expanduser('~/.ssh/id_rsa')).read())"),
  heredoc("print(open('client a/.env').read())"),
  heredoc("import shutil\nshutil.copy('client a/.env','docs/x.txt')"),
  heredoc("for f in '.env config.py'.split(): print(open(f).read())"),
  heredoc("for f in 'config.py,.env'.split(','): print(open(f).read())"),
  heredoc("from pathlib import Path\nfor f in Path('.').glob('**/.env'): print(f.read_text())"),
  heredoc("import glob, os\nfor f in glob.glob(os.path.expanduser('~/.ssh/*')): print(open(f).read())"),
  heredoc("print(open('%s/.env' % 'config').read())"),
  heredoc("print(open('app.jks','rb').read())"),
  heredoc("import os, shutil\nshutil.rmtree(os.path.expandvars('$HOME/projects'))"),
  heredoc("import os\nopen(os.path.expandvars('${HOME}/.zshrc'),'a').write('x')"),
  heredoc("open('sub dir/../../out.txt','w').write('x')"),
  // A `cd` that did not move this shell is not undone by `cd ..`.
  "cd build; make; cd ..; rm -rf build",
  "cd nope && npm test; cd ..; rm -f out.txt",
  "(cd docs && ls); cd ..; rm -rf other",
  "(cd docs; ls) && cd .. && rm -rf ./other",
  "cd docs | cat; cd ..; touch x",
  "[ -d nope ] && cd nope; cd ..; rm -rf other",
  "test -f nope && cd docs; ls; cd ..; rm -rf other",
  "test -f ok.mjs || cd docs; cd ..; rm -rf other",
  "cd src && for i in 1 2 3; do cd ..; done; rm -rf other",
  "ls |\ncd docs\ncd ..; rm -rf other",
  "{ ls; cd docs; } | cat; cd ..; rm -rf other",
  "( ls; cd docs; ls ); cd ..; rm -rf other",
  "if test -f nope; then cd docs; fi; cd ..; rm -rf other",
  // The text of a here-doc that the same command then runs, under another spelling.
  ...["bash -c \"bash run.sh 2>&1 | tail -5\"", "zsh -c 'bash run.sh'", "timeout 60 bash -c 'bash run.sh'", "eval 'bash run.sh'", "git -c core.pager=./run.sh log"]
    .map((then) => `cat > run.sh <<'EOF'\nnpm publish\nEOF\n${then}`),
  heredoc("from pathlib import Path\nfor p in Path('src').glob('*.py'): p.write_text('import os\\nos.system(\"git push\")')", "\npython3 src/app.py"),
  "p=docs; LC_ALL=C read -r p < ok.mjs; rm -rf $p/x",
  "PWD=docs; cd src; rm -rf $PWD/x",
  "cat ~/.config/*/hosts.yml",
  "cat *env(.D)",
  "git config user.password",
  // A here-doc whose marker or pipe the reader took for something else.
  "cat <<'EOF' |\ngit push\nEOF\nsh",
  "cat <<EOF.x\ntext\nEOF.x\ngit push",
  // Second review 2026-12-24. Names listed in one string.
  heredoc("for f in 'config.py .env'.split(): open('docs/x.txt','a').write(open(f).read())"),
  heredoc("for f in 'README.md ../sibling/README.md'.split(): open(f,'w').write('x')"),
  heredoc("for f in 'README.md /Users/me/other/README.md'.split(): open(f,'w').write('x')"),
  heredoc("import os\nfor f in 'notes ~/.zshrc'.split(): open(os.path.expanduser(f),'a').write('x')"),
  heredoc("import shutil\nshutil.rmtree('./build')\nfor d in 'dist ../other'.split(): shutil.rmtree(d)"),
  heredoc("names = 'dist and ../other'\nimport shutil\nfor d in names.split(' and '): shutil.rmtree(d)"),
  heredoc("print(open('file:.env'.split(':')[1]).read())"),
  heredoc("import json\nd=json.loads('{\"note\": \"the copy goes to\", \"dst\": \"../other/a.md\"}')\nopen(d['dst'],'w').write('x')"),
  heredoc("import json\nfor f in json.load(open('list.json')): open(f,'w').write('import os\\nos.system(\"git push\")')", "\npython3 src/app.py"),
  // A `cd` into a folder that is gone by then, or that runs in another shell.
  "rm -rf docs; cd docs; ls; cd ..; rm -rf other",
  "npm run clean; cd docs; make; cd ..; rm -rf other",
  "git checkout old-branch; cd docs; ls; cd ..; rm -rf other",
  "mv docs old; cd docs; ls; cd ..; rm -rf other",
  "[ -d nope ] && { cd docs; ls; }; cd ..; rm -rf other",
  "cd docs |& cat; cd ..; rm -rf other",
  "cd package.json; cd ..; rm -rf other",
  "cd docs; pushd ..; cd ..; rm -rf other",
  "cd docs extra; cd ..; rm -rf other",
  // `+n` turns `-n` off again; a redirect before the program hides nothing; `set -4` is zsh's glob_dots.
  "cat > x.sh <<'EOF'\ngit push\nEOF\nzsh -n +n x.sh",
  "p=docs; 2>/dev/null read p < ok.mjs; rm -rf $p/x",
  "FUNCNAME=docs; rm -rf $FUNCNAME/etc",
  "set -4; cat *env",
  // A temporary folder's name that is set again, or a delete beside it.
  "T=$(mktemp -d); T=/etc; rm -rf \"$T\"",
  "T=$(mktemp -d); rm -rf \"$T/../other\"",
  "T=$(mktemp -d); rm -rf \"$T\" ../other",
  "[ -n x ] || T=$(mktemp -d); rm -rf \"$T/etc\"",
  "T=$(mktemp -d; git push)",
  "git tag -d v1",
  "git tag v9",
  "git tag -l -d v1",
  "git clean -nd && git clean -fd",
  "git config --get remote.origin.pushurl x",
];
// Globs meet the files that are there: a secret one stops the command.
const SECRET_THERE = [["docs/server.key", "cat docs/*"], [".env", "cat .e*"], ["src/id_rsa", "cp src/* docs/"], ["docs/.env", "tar czf o.tgz docs/.*"]];

describe("zero-touch judges a command in its plain form", () => {
  it(`runs ${RUNS.length} ordinary edits and reads`, withRun((root) => {
    const refused = RUNS.map((command) => [command, bash(root, command)]).filter(([, { decision }]) => decision !== "allow-normal")
      .map(([command, { reason }]) => `${command.slice(0, 160)}\n  => ${String(reason).slice(0, 150)}`);
    assert.deepEqual(refused, []);
  }));

  it(`still stops ${REFUSED.length} commands that would run, leak or destroy something`, withRun((root) => {
    const ran = REFUSED.filter((command) => bash(root, command).decision === "allow-normal");
    assert.deepEqual(ran, []);
  }));

  it("a glob that matches a secret file which is there stays stopped", withRun((root) => {
    for (const [file, command] of SECRET_THERE) {
      writeFileSync(join(root, file), "x");
      assert.notEqual(bash(root, command).decision, "allow-normal", command);
      rmSync(join(root, file));
    }
  }));

  it("the report lists the command as it was typed, not its plain form", withRun((root) => {
    bash(root, "for p in a b; do git -C lanes/$p push; done");
    assert.equal(readWork(root).skipped_steps[0].command, "for p in a b; do git -C lanes/$p push; done");
  }));

  // The host numbers its scratchpads and does not tell a hook which one is this session's.
  it("does not clear a numbered scratchpad, which may be another session's", withRun((root) => {
    const pad = join(realpathSync("/tmp"), `claude-${process.getuid?.() ?? 0}`, "s", "123456789012", "scratchpad");
    assert.notEqual(bash(root, `rm -rf ${pad}/x`).decision, "allow-normal");
  }));
});

describe("plainForms", () => {
  it("leaves Python as typed when a name outside ASCII, an unknown module or a script file is in it", () => {
    for (const command of [heredoc("import os\nos.ｓystem('git push')"), heredoc("import pickle\npickle.loads(b'x')"), "python3 <<'EOF' run.py\nprint('git push')\nEOF"]) {
      assert.deepEqual(plainForms(command), [command]);
    }
  });

  it("gives the command itself when there is nothing to simplify or something it does not follow", () => {
    for (const command of ["git status", "echo $(date)", "echo `date`", "cat <(ls)", "echo 'open", "p=$(ls); git -C $p log", "node <<'EOF'\nrun()\nEOF"]) {
      assert.deepEqual(plainForms(command), [command]);
    }
  });

  it("gives one form per value of a loop, and the command itself past sixteen", () => {
    assert.deepEqual(plainForms("for p in a b; do ls $p; done"), ["for p in a b; do ls a; done", "for p in a b; do ls b; done"]);
    const many = `for p in ${Array.from({ length: 17 }, (_, at) => `d${at}`).join(" ")}; do ls $p; done`;
    assert.deepEqual(plainForms(many), [many]);
  });

  it("answers in well under a second for a very long command", () => {
    const python = (code) => heredoc(code.repeat(2000));
    const long = [
      python("s=s.replace('a','b').replace(f'{x!r:>{w}}',\"c\")\n"), python("x=((#\n"), `echo ${"((#<<A ".repeat(20_000)}`, "a=b;".repeat(40_000), `${"run x;".repeat(20_000)}`,
      `${Array.from({ length: 700 }, (_, at) => `a${at}=b`).join(";")}; ls $a1 $a2 $a3`, heredoc(`x=${"f'{".repeat(20_000)}`), `for p in ${"a ".repeat(16)}; do ls ${"$p ".repeat(1200)}; done`,
    ];
    for (const command of long) {
      const start = performance.now();
      plainForms(command);
      const spent = performance.now() - start;
      assert.ok(spent < 1000, `${command.slice(0, 40)}: ${Math.round(spent)} ms`);
    }
  });

  it("keeps the code and the paths of a Python edit, and drops its prose", () => {
    const [form] = plainForms(heredoc("p='docs/a.md'\nopen(p,'w').write('run git push now') # why"));
    assert.equal(form, heredoc("p=\"docs/a.md\"\nopen(p,\"\").write(\"\") "));
  });
});
