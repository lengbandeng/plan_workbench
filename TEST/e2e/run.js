'use strict';
/* 回归测试入口：node run.js [--only=关键字] */
const fs = require('fs');
const path = require('path');
const harness = require('./lib/harness');
const app = require('./lib/app');
const browserHolder = require('./lib/browser');

const arg = process.argv.slice(2).find(a => a.startsWith('--only='));
const filter = arg ? arg.slice('--only='.length) : null;

const specDir = path.join(__dirname, 'specs');
const files = fs.readdirSync(specDir).filter(f => f.endsWith('.js')).sort();

for (const f of files) {
  const mod = require(path.join(specDir, f));
  const group = mod.group || f;
  const tests = (mod.tests || []).filter(t => !filter || `${group} ${t.name}`.includes(filter));
  harness.group(group, tests);
}

(async () => {
  process.stdout.write('回归测试 · 个人计划安排工作台\n');
  process.stdout.write(`应用：${app.TEST_APP}\n`);
  process.stdout.write(`模式：Playwright 驱动系统 Edge${filter ? `（过滤：${filter}）` : ''}\n`);

  let browser = null;
  const cleanup = async code => {
    try { if (browser) await browser.close(); } catch (e) { /* 忽略 */ }
    process.exit(code);
  };
  process.on('SIGINT', () => { cleanup(130); });

  try {
    browser = await app.launch();
  } catch (e) {
    process.stdout.write(`\n\x1b[31m启动浏览器失败：${e.message}\x1b[0m\n`);
    process.exit(2);
  }
  browserHolder.set(browser);

  const results = await harness.runAll();
  const allPass = harness.summary(results);
  /* 09 组发布演练会在 .sandbox 里复制整套结构，跑完清掉 */
  try { fs.rmSync(path.join(__dirname, '.sandbox'), { recursive: true, force: true }); } catch (e) { /* 忽略 */ }
  await cleanup(allPass ? 0 : 1);
})().catch(async e => {
  process.stdout.write(`\n\x1b[31m运行器异常：${e && e.stack || e}\x1b[0m\n`);
  process.exit(3);
});