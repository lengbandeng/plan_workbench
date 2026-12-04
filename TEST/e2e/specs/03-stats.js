'use strict';
const app = require('../lib/app');
const { ok, eq, includes } = require('../lib/harness');
const browser = require('../lib/browser');

module.exports = {
  group: '03 · 统计口径与边界判定',
  tests: [
    {
      name: '今日到期 / 已逾期 / 进行中 的口径与边界（今天 23:59 vs 00:00 vs 昨天）',
      async fn() {
        const now = Date.now();
        const today = app.dayOffset(now, 0);
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'due1', title: '今天无时刻', deadline: today },                    // 23:59 → 今日到期
            { id: 'over1', title: '今天 00:00', deadline: today, dlTime: '00:00' },  // 已过硬 → 逾期
            { id: 'over2', title: '昨天', deadline: app.dayOffset(now, -1) },        // 逾期
            { id: 'future1', title: '明天', deadline: app.dayOffset(now, 1) },       // 都不算
            { id: 'none1', title: '无期限', deadline: '' }                            // 都不算
          ]
        });
        try {
          const s = await t.stats();
          eq(s.due, 1, '今日到期数');
          eq(s.overdue, 2, '逾期数');
          eq(s.active, 5, '进行中数（含逾期与今日到期）');
          eq(s.done, 0, '已完成数');
        } finally { await t.close(); }
      }
    },
    {
      name: '铃铛角标 = 今日到期 + 逾期，为 0 时置灰',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'a', title: 'A', deadline: app.dayOffset(Date.now(), 0) },
            { id: 'b', title: 'B', deadline: app.dayOffset(Date.now(), -2) },
            { id: 'c', title: 'C', deadline: app.dayOffset(Date.now(), 5) }
          ]
        });
        try {
          eq((await t.page.locator('#bellCount').textContent()).trim(), '2', '角标数字');
          ok(!(await t.page.locator('#bellCount').getAttribute('class')).includes('zero'), '有提醒时不应置灰');
        } finally { await t.close(); }

        const t2 = await app.open(browser.get(), { tasks: [{ id: 'x', title: 'X', deadline: app.dayOffset(Date.now(), 9) }] });
        try {
          eq((await t2.page.locator('#bellCount').textContent()).trim(), '0', '无提醒时角标为 0');
          includes(await t2.page.locator('#bellCount').getAttribute('class'), 'zero', '无提醒时应置灰');
        } finally { await t2.close(); }
      }
    },
    {
      name: '今日提醒条：有逾期/今日到期时显示，关闭后隐藏',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'a', title: 'A', deadline: app.dayOffset(Date.now(), 0) },
            { id: 'b', title: 'B', deadline: app.dayOffset(Date.now(), -2) }
          ]
        });
        try {
          const cls = await t.page.locator('#remindBanner').getAttribute('class');
          ok(!cls.includes('hidden'), '应显示提醒条');
          const txt = await t.page.locator('#remindBannerText').textContent();
          includes(txt, '1 项已逾期', '提醒条逾期数');
          includes(txt, '1 项今天到期', '提醒条今日到期数');

          await t.page.locator('#rbClose').click();
          await t.page.waitForTimeout(120);
          includes(await t.page.locator('#remindBanner').getAttribute('class'), 'hidden', '关闭后应隐藏');
        } finally { await t.close(); }
      }
    },
    {
      name: '点统计数字弹出清单，条数与口径一致',
      async fn() {
        const now = Date.now();
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'a', title: '今天到期甲', deadline: app.dayOffset(now, 0) },
            { id: 'b', title: '逾期乙', deadline: app.dayOffset(now, -1) },
            { id: 'c', title: '普通丙', deadline: app.dayOffset(now, 5) }
          ]
        });
        try {
          await t.page.locator('#statsBar .stat[data-filter="due"]').click();
          await t.page.waitForSelector('#modalRoot .overlay');
          let text = await t.page.locator('#modalRoot').textContent();
          includes(text, '今天到期甲', '到期清单应含对应任务');
          ok(!text.includes('逾期乙'), '到期清单不应含逾期任务');
          await t.closeModal();

          await t.page.locator('#statsBar .stat[data-filter="overdue"]').click();
          await t.page.waitForSelector('#modalRoot .overlay');
          text = await t.page.locator('#modalRoot').textContent();
          includes(text, '逾期乙', '逾期清单应含逾期任务');
          await t.closeModal();

          await t.page.locator('#statsBar .stat[data-filter="active"]').click();
          await t.page.waitForSelector('#modalRoot .overlay');
          text = await t.page.locator('#modalRoot').textContent();
          for (const title of ['今天到期甲', '逾期乙', '普通丙']) includes(text, title, '进行中清单应含 ' + title);
          await t.closeModal();
        } finally { await t.close(); }
      }
    },
    {
      name: '顶部统计与左侧统计数字一致',
      async fn() {
        const now = Date.now();
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'a', title: 'A', deadline: app.dayOffset(now, 0) },
            { id: 'b', title: 'B', deadline: app.dayOffset(now, -1) },
            { id: 'c', title: 'C', deadline: app.dayOffset(now, 3) }
          ]
        });
        try {
          const top = await t.page.evaluate(() => {
            const o = {};
            document.querySelectorAll('#statsBar .stat').forEach(b => o[b.dataset.filter] = b.querySelector('b').textContent);
            return o;
          });
          const side = await t.page.evaluate(() => {
            const o = {};
            document.querySelectorAll('#sideStats .ss-row').forEach(b => o[b.dataset.filter] = b.querySelector('b').textContent);
            return o;
          });
          eq(side.active, top.active, 'active 应一致');
          eq(side.due, top.due, 'due 应一致');
          eq(side.overdue, top.overdue, 'overdue 应一致');
          eq(side.done, top.done, 'done 应一致');
        } finally { await t.close(); }
      }
    }
  ]
};