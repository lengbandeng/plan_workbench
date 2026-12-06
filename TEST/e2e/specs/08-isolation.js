'use strict';
const fs = require('fs');
const app = require('../lib/app');
const { ok, eq, includes, notIncludes } = require('../lib/harness');
const browser = require('../lib/browser');

/* 版本号从正式版文件里读，避免每次发版都要手改断言 */
const PROD_VER = (/const BUILD_VERSION = '([^']*)';/.exec(fs.readFileSync(app.PROD_APP, 'utf8')) || [])[1];

module.exports = {
  group: '08 · 双轨隔离：数据 key 不串',
  tests: [
    {
      name: '同浏览器下，测试版只读自己的 key，看不到正式版数据',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'T1', title: '测试版数据' }],
          prodTasks: [{ id: 'P1', title: '正式版数据' }]
        });
        try {
          const text = await t.page.locator('#modules').textContent();
          includes(text, '测试版数据', '应显示测试数据');
          notIncludes(text, '正式版数据', '不应显示正式版数据');

          const testSt = await t.state('test');
          const prodSt = await t.state('prod');
          eq(testSt.tasks.core.length, 1, '测试 key 应有 1 条');
          eq(testSt.tasks.core[0].id, 'T1', '测试 key 里是 T1');
          eq(prodSt.tasks.core.length, 1, '正式 key 应有 1 条');
          eq(prodSt.tasks.core[0].id, 'P1', '正式 key 里是 P1');
        } finally { await t.close(); }
      }
    },
    {
      name: '在测试版里加任务，不会写进正式版 key',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [],
          prodTasks: [{ id: 'P1', title: '正式版数据' }]
        });
        try {
          await t.page.locator('#btnNewTask').click();
          await t.page.locator('#f_title').fill('只该进测试环境');
          await t.page.locator('[data-save]').click();
          await t.waitState(s => s.tasks.core.some(x => x.title === '只该进测试环境'), '任务未写入测试 key');

          const prodSt = await t.state('prod');
          eq(prodSt.tasks.core.length, 1, '正式 key 任务数不应变化');
          eq(prodSt.tasks.core[0].title, '正式版数据', '正式 key 内容不应变化');
        } finally { await t.close(); }
      }
    },
    {
      name: '两个 key 同时存在时互不覆盖（各写各的）',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'T1', title: '测试甲' }],
          prodTasks: [{ id: 'P1', title: '正式甲' }]
        });
        try {
          await t.page.locator('#btnNewTask').click();
          await t.page.locator('#f_title').fill('测试乙');
          await t.page.locator('[data-save]').click();
          await t.waitState(s => s.tasks.core.length === 2, '测试 key 未写入第二条');

          const keys = await t.page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('onionPlan')));
          ok(keys.includes('onionPlan.state.v2.test'), '缺测试 key');
          ok(keys.includes('onionPlan.state.v2'), '缺正式 key');

          const prodSt = await t.state('prod');
          eq(prodSt.tasks.core.length, 1, '正式 key 仍应只有 1 条');
        } finally { await t.close(); }
      }
    },
    {
      name: '正式版页面：标题无 [TEST]、无 is-test 类、页脚为正式版',
      async fn() {
        const t = await app.open(browser.get(), {
          url: app.PROD_URL,
          prodTasks: [{ id: 'P1', title: '正式版任务' }]
        });
        try {
          eq(await t.page.title(), '计划表', '正式版标题不应带 [TEST]');
          notIncludes(await t.page.evaluate(() => document.body.className), 'is-test', '正式版不应带 is-test 类');
          eq((await t.page.locator('#verLine').textContent()).trim(), `v${PROD_VER} · 正式版`, '正式版页脚');
          includes(await t.page.locator('#modules').textContent(), '正式版任务', '应读到正式数据');
        } finally { await t.close(); }
      }
    }
  ]
};