import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const clientPaths = [
  '.env.example', '.gitattributes', '.gitignore', 'e2e', 'eslint.config.js', 'fixtures',
  'index.html', 'package.json', 'package-lock.json', 'playwright.config.ts', 'prompts',
  'public', 'src', 'tools/workflow/지시서', 'tsconfig.app.json', 'tsconfig.json',
  'tsconfig.node.json', 'vercel.json', 'vite.config.ts',
];
const serverPaths = [
  '.gitattributes', '.gitignore', '.github/workflows/keep-warm.yml', 'server', 'supabase', 'render.yaml',
];

const [output, ref = 'HEAD'] = process.argv.slice(2);
if (!output) {
  console.error('사용법: node tools/course-export.mjs <새 출력 폴더> [커밋 또는 트리]');
  process.exit(1);
}

function git(args, options = {}) {
  return execFileSync('git', args, { cwd: repo, ...options });
}

const target = resolve(output);
if (existsSync(target)) throw new Error(`새 출력 폴더를 지정해 주세요. 이미 있습니다. ${target}`);
const tree = git(['rev-parse', '--verify', '--end-of-options', `${ref}^{tree}`], { encoding: 'utf8' }).trim();
const staging = mkdtempSync(join(dirname(target), '.wingwing-export-'));
const index = join(staging, 'source.index');
const gitEnv = { ...process.env, GIT_INDEX_FILE: index };
git(['read-tree', tree], { env: gitEnv });

function exportProject(role, paths) {
  const project = join(staging, `WingWing-${role}`);
  mkdirSync(project);
  const files = git(['ls-tree', '--name-only', '-r', '-z', tree, '--', ...paths]);
  git(['checkout-index', '-z', '--stdin', `--prefix=${project}${sep}`], { env: gitEnv, input: files });

  const workflows = join(project, '.github', 'workflows');
  mkdirSync(workflows, { recursive: true });
  for (const [source, destination] of [
    [`${role}.md`, join(project, 'README.md')],
    [`${role}.yml`, join(workflows, 'ci.yml')],
  ]) {
    writeFileSync(destination, git(['show', `${tree}:tools/course-export/${source}`]));
  }
  return project;
}

function setScripts(file, edit) {
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  edit(manifest.scripts);
  writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

const client = exportProject('client', clientPaths);
setScripts(join(client, 'package.json'), (scripts) => {
  scripts['security:check'] = 'npm audit --audit-level=moderate';
});

const server = exportProject('server', serverPaths);
// 과목을 만드는 운영 도구는 원본 저장소의 화면 코드와 자료를 함께 쓴다.
rmSync(join(server, 'server', 'scripts', 'workflow.ts'));
setScripts(join(server, 'server', 'package.json'), (scripts) => {
  delete scripts.workflow;
  scripts['security:check'] = 'npm audit --audit-level=moderate && jest --runInBand tests/security tests/upload-policy';
});

rmSync(index);
renameSync(staging, target);
console.log(`WingWing 클라이언트와 서버를 내보냈습니다. ${target}\n원본 트리 ${tree}`);
