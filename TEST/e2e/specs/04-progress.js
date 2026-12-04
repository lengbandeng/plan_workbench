'use strict';
const app = require('../lib/app');
const { ok, eq, near, includes } = require('../lib/harness');
const browser = require('../lib/browser');

module.exports = {
  group: '04 · 进度条：分档、比例、无期限、已完成',
  tests: [
    {
      name: '五种截止距离对应五种颜色档位（far/d7/d3/d1/over）',
      async fn() {
        const now = Date.now();
        const near12h = app.dateTimeAfter(now, 12 * 3600e3);
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'far8', title: '八天后', deadline: app.dayOffset(now, 8) },
            { id: 'd7', title: '五天后', deadline: app.dayOffset(now, 5) },
            { id: 'd3', title: '两天后', deadline: app.dayOffset(now, 2) },
            { id: 'd1', title: '十二小时后', deadline: near12h.deadline, dlTime: near12h.dlTime },
            { id: 'over', title: '昨天', deadline: app.dayOffset(now, -1) }
          ]
        });
        try {
          const expect = { far8: 'far', d7: 'd7', d3: 'd3', d1: 'd1', over: 'over' };
          for (const [id, cls] of Object.entries(expect)) {
            const classes = await t.page.locator(`.task[data-id="${id}"] .t-progress`).getAttribute('class');
            includes(classes, `cls-${cls}`, `${id} 的进度档位应为 ${cls}（实际 ${classes}）`);
          }
        } finally { await t.close(); }
      }
    },
    {
      name: '无期限任务：灰条、0%、标签「无期限」',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [{ id: 'pn', title: '没有截止日', deadline: '' }] });
        try {
          includes(await t.page.locator('.task[data-id="pn"] .t-progress').getAttribute('class'), 'cls-none', '应为 cls-none');
          eq(await t.page.locator('.task[data-id="pn"] .tp-fill').evaluate(el => el.style.width), '0%', '填充宽度');
          eq((await t.page.locator('.task[data-id="pn"] .tp-label').textContent()).trim(), '无期限', '标签文案');
        } finally { await t.close(); }
      }
    },
    {
      name: '已完成任务：绿色满格 + 「✓ 已完成」',
      async fn() {
        const t = await app.open(browser.get(), {
          completed: [{ id: 'pd', title: '已经做完了', deadline: app.dayOffset(Date.now(), 3) }]
        });
        try {
          includes(await t.page.locator('.task[data-id="pd"] .t-progress').getAttribute('class'), 'cls-done', '应为 cls-done');
          eq(await t.page.locator('.task[data-id="pd"] .tp-fill').evaluate(el => el.style.width), '100%', '填充宽度');
          includes((await t.page.locator('.task[data-id="pd"] .tp-label').textContent()).trim(), '已完成', '标签文案');
        } finally { await t.close(); }
      }
    },
    {
      name: '进度百分比 = 已用时间 / 创建到截止的总时长',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'p8', title: '八天后', deadline: app.dayOffset(Date.now(), 8) }]
        });
        try {
          const now = t.nowMs;
          const dl = new Date(now); dl.setDate(dl.getDate() + 8); dl.setHours(23, 59, 0, 0);
          const start = now - 10 * 86400000;              // 种子数据的 createdAt = 10 天前
          const expected = Math.max(0, Math.min(100, Math.round((now - start) / (dl.getTime() - start) * 100)));
          const width = await t.page.locator('.task[data-id="p8"] .tp-fill').evaluate(el => el.style.width);
          const actual = parseInt(width, 10);
          near(actual, expected, 2, `进度百分比（期望约 ${expected}%）`);
          includes(await t.page.locator('.task[data-id="p8"] .t-progress').getAttribute('title'), `已用掉 ${actual}% 的时间`, 'tooltip 应含已用比例');
        } finally { await t.close(); }
      }
    },
    {
      name: '逾期任务的标签显示「逾期 N 天」而不是负数剩余',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'po', title: '逾期了', deadline: app.dayOffset(Date.now(), -2) }]
        });
        try {
          const label = (await t.page.locator('.task[data-id="po"] .tp-label').textContent()).trim();
          includes(label, '逾期', '应显示逾期');
          ok(!label.includes('-'), `不应出现负号：${label}`);
        } finally { await t.close(); }
      }
    }
  ]
};