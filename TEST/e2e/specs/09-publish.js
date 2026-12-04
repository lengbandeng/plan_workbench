'use strict';
/* 发布/回滚脚本演练：全部在 .sandbox 里做，绝不碰真实的正版文件 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const app = require('../lib/app');
const { ok, eq, includes, notIncludes } = require('../lib/harness');

const SANDBOX_ROOT = path.join(__dirname, '..', '.sandbox');
const NEW_HEADING = '## v9.9.9（2026-12-04）回归测试专用发布';

function makeSandbox(name) {
  const dir = path.join(SANDBOX_ROOT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'TEST', 'archive'), { recursive: true });
  fs.copyFileSync(app.PROD_APP, path.join(dir, 'index.html'));
  fs.copyFileSync(path.join(app.PROJECT_ROOT, '更新日志.md'), path.join(dir, '更新日志.md'));
  fs.copyFileSync(app.TEST_APP, path.join(dir, 'TEST', 'index.html'));
  fs.copyFileSync(path.join(app.TEST_DIR, 'promote.ps1'), path.join(dir, 'TEST', 'promote.ps1'));
  fs.copyFileSync(path.join(app.TEST_DIR, 'rollback.ps1'), path.join(dir, 'TEST', 'rollback.ps1'));
  fs.writeFileSync(path.join(dir, 'TEST', 'VERSION.txt'), '9.9.9', 'utf8');
  fs.writeFileSync(path.join(dir, 'TEST', 'CHANGELOG.md'), `${NEW_HEADING}\n\n- 沙箱演练，不发布到真实项目。\n`, 'utf8');
  // 把测试版的版本号改成 9.9.9-dev，模拟"改完功能准备发布"
  const p = path.join(dir, 'TEST', 'index.html');
  const html = fs.readFileSync(p, 'utf8').replace(/const BUILD_VERSION = '[^']*';/, "const BUILD_VERSION = '9.9.9-dev';");
  fs.writeFileSync(p, html, 'utf8');
  return dir;
}

function runPs(dir, script) {
  return spawnSync('powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(dir, 'TEST', script), '-Yes'],
    { encoding: 'utf8', cwd: dir, timeout: 60000 });
}

const read = p => fs.readFileSync(p, 'utf8');
const count = (s, sub) => s.split(sub).length - 1;

module.exports = {
  group: '09 · 发布与回滚脚本（沙箱演练）',
  tests: [
    {
      name: 'promote：切换 BUILD、写入版本号、生成两份备份、合并日志',
      async fn() {
        const dir = makeSandbox('promote');
        const res = runPs(dir, 'promote.ps1');
        ok(res.status === 0, `promote 退出码 ${res.status}\n${res.stdout}\n${res.stderr}`);

        const prod = read(path.join(dir, 'index.html'));
        includes(prod, "const BUILD = 'prod';", '正式版 BUILD 应为 prod');
        includes(prod, "const BUILD_VERSION = '9.9.9';", '正式版版本号应取自 VERSION.txt');
        notIncludes(prod, "const BUILD = 'test';", '正式版不应残留 test 标记');

        const archive = fs.readdirSync(path.join(dir, 'TEST', 'archive'));
        eq(archive.filter(f => /^prod-\d{8}-\d{6}\.html$/.test(f)).length, 1, '应生成 1 份正式版备份');
        eq(archive.filter(f => /^更新日志-\d{8}-\d{6}\.md$/.test(f)).length, 1, '应生成 1 份日志备份');

        const log = read(path.join(dir, '更新日志.md'));
        eq(count(log, NEW_HEADING), 1, '新版本日志应合并进正式日志且只出现一次');
        includes(log, '<!-- NEW-RELEASES -->', '插入点标记应保留');
      }
    },
    {
      name: 'promote：同版本重复发布不会重复插入日志',
      async fn() {
        const dir = makeSandbox('repeat');
        const first = runPs(dir, 'promote.ps1');
        ok(first.status === 0, `第一次 promote 失败\n${first.stdout}\n${first.stderr}`);
        const second = runPs(dir, 'promote.ps1');
        ok(second.status === 0, `第二次 promote 失败\n${second.stdout}\n${second.stderr}`);

        const log = read(path.join(dir, '更新日志.md'));
        eq(count(log, NEW_HEADING), 1, '日志 heading 不应重复');
        includes(second.stdout, '跳过日志合并', '应提示跳过合并');
      }
    },
    {
      name: 'promote：BUILD 标记不唯一时拒绝发布且不改正式版',
      async fn() {
        const dir = makeSandbox('badbuild');
        const before = read(path.join(dir, 'index.html'));
        const p = path.join(dir, 'TEST', 'index.html');
        fs.appendFileSync(p, "\n<!-- dup --> const BUILD = 'test';\n", 'utf8');

        const res = runPs(dir, 'promote.ps1');
        ok(res.status !== 0, '应当以非零退出码失败');
        const out = `${res.stdout}\n${res.stderr}`;
        includes(out, 'BUILD 标记异常', '应给出明确错误信息');
        eq(read(path.join(dir, 'index.html')), before, '正式版文件不应被改动');
        eq(fs.readdirSync(path.join(dir, 'TEST', 'archive')).length, 0, '失败时不应产生备份');
      }
    },
    {
      name: 'rollback：恢复上一份正式版并把当前版本另存为回滚前备份',
      async fn() {
        const dir = makeSandbox('rollback');
        const beforeProd = read(path.join(dir, 'index.html'));
        const res = runPs(dir, 'promote.ps1');
        ok(res.status === 0, `promote 失败\n${res.stdout}\n${res.stderr}`);
        includes(read(path.join(dir, 'index.html')), "const BUILD_VERSION = '9.9.9';", '发布后应是 9.9.9');

        const rb = runPs(dir, 'rollback.ps1');
        ok(rb.status === 0, `rollback 失败\n${rb.stdout}\n${rb.stderr}`);
        eq(read(path.join(dir, 'index.html')), beforeProd, '回滚后应与发布前逐字节一致');

        const archive = fs.readdirSync(path.join(dir, 'TEST', 'archive'));
        ok(archive.some(f => f.startsWith('prod-before-rollback-')), '应生成回滚前备份');
      }
    },
    {
      name: 'rollback：没有备份时明确报错，不静默失败',
      async fn() {
        const dir = makeSandbox('nobackup');
        const res = runPs(dir, 'rollback.ps1');
        ok(res.status !== 0, '无备份时应非零退出');
        includes(`${res.stdout}\n${res.stderr}`, '没有可回滚', '应给出明确提示');
      }
    }
  ]
};