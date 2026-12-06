'use strict';
const fs = require('fs');
const app = require('../lib/app');
const { ok, eq, includes } = require('../lib/harness');
const browser = require('../lib/browser');

/* 版本号从被测文件里读，避免每次发版都要手改断言 */
const TEST_VER = (/const BUILD_VERSION = '([^']*)';/.exec(fs.readFileSync(app.TEST_APP, 'utf8')) || [])[1];

module.exports = {
  group: '01 · 冒烟：页面能起来且没变质',
  tests: [
    {
      name: '测试版启动无 pageerror，标题/body 类/页脚均正确',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        try {
          eq(await t.page.title(), '[TEST] 计划表', '页面标题');
          includes(await t.page.evaluate(() => document.body.className), 'is-test', 'body 应带 is-test 类');
          eq((await t.page.locator('#verLine').textContent()).trim(), `v${TEST_VER} · 测试版（数据独立）`, '页脚版本应与 BUILD_VERSION 一致');
          const pageErrors = t.errors.filter(e => e.startsWith('pageerror:'));
          ok(pageErrors.length === 0, '存在 JS 运行时错误：\n' + pageErrors.join('\n'));
        } finally { await t.close(); }
      }
    },
    {
      name: '空状态下显示全部 6 个模块，且无空模块折叠条',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        try {
          eq(await t.page.locator('#modules .module').count(), 6, '模块数量');
          eq(await t.page.locator('.empty-toggle').count(), 0, '空状态不应出现折叠条');
        } finally { await t.close(); }
      }
    },
    {
      name: '五个核心区块都在 DOM 里',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        try {
          for (const sel of ['#statsBar', '#sideStats', '#modules', '#view-list', '#view-flow', '#btnNewTask', '#btnResched', '#btnUndo', '#modalRoot', '#toast']) {
            ok(await t.page.locator(sel).count() === 1, `缺少元素 ${sel}`);
          }
        } finally { await t.close(); }
      }
    },
    {
      name: '测试版不写入正式版数据 key',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [{ id: 'a', title: 'A' }] });
        try {
          const prod = await t.state('prod');
          eq(prod, null, '正式版 key 不应被创建');
          const test = await t.state('test');
          eq(test.tasks.core.length, 1, '测试 key 里应有 1 条任务');
        } finally { await t.close(); }
      }
    }
  ]
};