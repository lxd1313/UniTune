import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function run(cmd, args, opts = {}) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...opts,
  });
}

function parseArgs(argv) {
  const args = argv.slice(2);
  let version = '';
  let notes = '';
  let dryRun = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--dry-run') {
      dryRun = true;
    } else if (a === '--notes' && args[i + 1]) {
      notes = args[++i];
    } else if (!a.startsWith('-') && !version) {
      version = a.replace(/^[vV]+/, '');
    }
  }
  return { version, notes, dryRun };
}

function main() {
  const { version, notes, dryRun } = parseArgs(process.argv);
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
    console.error('用法: npm run release -- <x.y.z> [--notes "更新说明"] [--dry-run]');
    process.exit(1);
  }

  const pkgPath = path.resolve('package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const prevVersion = pkg.version;
  pkg.version = version;

  if (!dryRun) {
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  }
  console.log(`版本号变更: ${prevVersion} -> ${version}${dryRun ? ' (dry-run)' : ''}`);

  run('npm', ['run', 'typecheck']);
  run('npm', ['test']);
  run('npm', ['run', 'build']);

  const tag = `v${version}`;
  const releaseNotes = notes || `合声 UniTune ${tag} 版本发布`;

  if (dryRun) {
    console.log(`\n[dry-run] 将提交代码、打标签 ${tag}、自动推送 origin main --tags 并创建 GitHub Release`);
    return;
  }

  run('git', ['add', '-A']);
  run('git', ['commit', '-m', `chore(release): ${tag}`]);
  run('git', ['tag', tag]);
  run('git', ['push', 'origin', 'main', '--tags']);
  run('gh', ['release', 'create', tag, '--title', `合声 UniTune ${tag}`, '--notes', releaseNotes]);

  console.log(`\n发布完成！已自动推送至 GitHub 并创建 Release: ${tag}`);
}

main();
