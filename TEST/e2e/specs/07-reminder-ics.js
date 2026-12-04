'use strict';
const fs = require('fs');
const app = require('../lib/app');
const { ok, eq, includes, notIncludes } = require('../lib/harness');
const browser = require('../lib/browser');

module.exports = {
  group: '07 · 提醒中心与 .ics 导出',
  tests: [
    {
      name: '提醒中心列出需要关注的任务，条数与铃铛一致',
      async fn() {
        const now = Date.now();
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'a', title: '今天到期甲', deadline: app.dayOffset(now, 0) },
            { id: 'b', title: '逾期乙', deadline: app.dayOffset(now, -2) },
            { id: 'c', title: '很久以后丙', deadline: app.dayOffset(now, 30) }
          ]
        });
        try {
          await t.page.locator('#btnRemind').click();
          await t.page.waitForSelector('#modalRoot .overlay');
          const rows = await t.page.locator('.rm-row').count();
          const bell = Number((await t.page.locator('#bellCount').textContent()).trim());
          eq(rows, bell, '关注列表条数应与铃铛角标一致');
          const text = await t.page.locator('#modalRoot').textContent();
          includes(text, '今天到期甲', '应含今日到期任务');
          includes(text, '逾期乙', '应含逾期任务');
          notIncludes(text, '很久以后丙', '30 天后的任务不应出现在关注列表');
        } finally { await t.close(); }
      }
    },
    {
      name: '提醒自检区域信息齐全（检查频率 / 静音时段 / 近 24 小时数）',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        try {
          await t.page.locator('#btnRemind').click();
          await t.page.waitForSelector('#modalRoot .overlay');
          const text = await t.page.locator('#modalRoot').textContent();
          includes(text, '每 30 秒检查一次', '应说明检查频率');
          includes(text, '静音时段', '应显示静音时段');
          includes(text, '近 24 小时任务', '应显示近 24 小时任务数');
          includes(text, '页面状态：打开中', '应显示页面状态');
        } finally { await t.close(); }
      }
    },
    {
      name: '提醒设置改动会持久化（重载后仍生效）',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        try {
          await t.page.locator('#btnRemind').click();
          await t.page.waitForSelector('#rm_d1');
          ok(await t.page.locator('#rm_d1').isChecked(), '默认应勾选「提前 1 天」');
          await t.page.locator('#rm_d1').uncheck();
          await t.waitState(s => s.settings && s.settings.remind && s.settings.remind.stages.d1 === false, '设置未落盘');
          await t.closeModal();

          await t.page.reload({ waitUntil: 'load' });
          await t.page.waitForSelector('#statsBar .stat');
          await t.page.locator('#btnRemind').click();
          await t.page.waitForSelector('#rm_d1');
          ok(!(await t.page.locator('#rm_d1').isChecked()), '重载后「提前 1 天」应仍为未勾选');
        } finally { await t.close(); }
      }
    },
    {
      name: '在提醒中心点「完成」直接把任务归档',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'a', title: '就地完成我', deadline: app.dayOffset(Date.now(), 0) }]
        });
        try {
          await t.page.locator('#btnRemind').click();
          await t.page.waitForSelector('.rm-row[data-id="a"]');
          await t.page.locator('.rm-row[data-id="a"] [data-rm="done"]').click();
          const st = await t.waitState(s => s.tasks.completed.length === 1, '未归档');
          eq(st.tasks.completed[0].id, 'a', '归档的应是该任务');
          eq((await t.stats()).done, 1, '统计 done');
        } finally { await t.close(); }
      }
    },
    {
      name: '.ics 导出：结构完整、事件数正确、含闹钟',
      async fn() {
        const now = Date.now();
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'a', title: '有期限甲', deadline: app.dayOffset(now, 2), dlTime: '09:30' },
            { id: 'b', title: '有期限乙', deadline: app.dayOffset(now, 4) },
            { id: 'c', title: '无期限丙', deadline: '' }
          ]
        });
        try {
          await t.page.locator('#btnRemind').click();
          await t.page.waitForSelector('#rm_ics');
          const [download] = await Promise.all([
            t.page.waitForEvent('download', { timeout: 8000 }),
            t.page.locator('#rm_ics').click()
          ]);
          const file = await download.path();
          ok(file, '应产生下载文件');
          const ics = fs.readFileSync(file, 'utf8');

          includes(ics, 'BEGIN:VCALENDAR', '缺 VCALENDAR');
          includes(ics, 'END:VCALENDAR', '缺 END:VCALENDAR');
          includes(ics, 'BEGIN:VEVENT', '缺 VEVENT');
          includes(ics, 'BEGIN:VALARM', '缺 VALARM');
          includes(ics, 'TRIGGER:-PT30M', '缺提前 30 分钟闹钟');
          includes(ics, 'SUMMARY:有期限甲', '缺任务标题');
          includes(ics, 'SUMMARY:有期限乙', '缺第二个任务标题');
          notIncludes(ics, '无期限丙', '无截止日期的任务不应导出');

          const events = (ics.match(/BEGIN:VEVENT/g) || []).length;
          eq(events, 2, 'VEVENT 数量应等于带截止日期的任务数');
          ok(/DTSTART:\d{8}T\d{6}Z/.test(ics), 'DTSTART 应为 UTC 时间戳格式');
        } finally { await t.close(); }
      }
    }
  ]
};