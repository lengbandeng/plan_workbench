'use strict';
const app = require('../lib/app');
const { ok, eq, includes } = require('../lib/harness');
const browser = require('../lib/browser');

module.exports = {
  group: '05 · 空模块折叠',
  tests: [
    {
      name: '有任务时只显示非空模块，空模块收进折叠条',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'a', title: '唯一任务', list: 'core' }]
        });
        try {
          eq(await t.page.locator('#modules .module').count(), 1, '只应显示 1 个模块');
          eq(await t.page.locator('#modules .module').getAttribute('data-list'), 'core', '显示的应是 core');
          ok(await t.page.locator('#btnShowEmpty').count() === 1, '应有「展开」折叠条');
          const txt = await t.page.locator('#btnShowEmpty').textContent();
          includes(txt, '空模块 4 个', '折叠条文案里的空模块数量');
          includes(txt, '月计划', '折叠条应列出空模块名字');
        } finally { await t.close(); }
      }
    },
    {
      name: '点折叠条展开 → 6 个模块全出来，再点收起',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'a', title: '唯一任务', list: 'core' }]
        });
        try {
          await t.page.locator('#btnShowEmpty').click();
          eq(await t.page.locator('#modules .module').count(), 6, '展开后应有 6 个模块');
          ok(await t.page.locator('#btnHideEmpty').count() === 1, '应变成「收起」');
          includes(await t.page.locator('#btnHideEmpty').textContent(), '空模块已展开', '收起文案');

          await t.page.locator('#btnHideEmpty').click();
          eq(await t.page.locator('#modules .module').count(), 1, '收起后回到 1 个模块');
        } finally { await t.close(); }
      }
    },
    {
      name: '完全没有任务时显示全部模块，且没有折叠条',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        try {
          eq(await t.page.locator('#modules .module').count(), 6, '空状态应显示 6 个模块');
          eq(await t.page.locator('.empty-toggle').count(), 0, '空状态不应有折叠条');
          eq(await t.page.locator('.empty-add').count(), 5, '5 个未完成模块各有一个「添加第一个任务」');
        } finally { await t.close(); }
      }
    },
    {
      name: '空模块里的「＋ 添加第一个任务」整块可点，且带出正确模块',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        try {
          await t.page.locator('.module[data-list="daily"] .empty-add').click();
          await t.page.waitForSelector('#modalRoot .overlay');
          eq(await t.page.locator('#f_list').inputValue(), 'daily', '弹窗应预选日计划');
          await t.page.locator('#f_title').fill('从空模块加的');
          await t.page.locator('[data-save]').click();
          eq(await t.page.locator('.module[data-list="daily"] .task').count(), 1, '应落到 daily 模块');
        } finally { await t.close(); }
      }
    }
  ]
};