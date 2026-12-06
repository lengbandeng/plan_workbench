'use strict';
/* 14 · 容量提示：今日「待办 N · 逾期 M」+ 一键挪走进重排助手
   口径（D-22）：只统计非重复任务，与重排助手的范围一致；重复任务单独报数，不参与挪动。
   只陈述数字，不做阈值判断、不自动重排。 */
const app = require('../lib/app');
const { ok, eq, includes } = require('../lib/harness');
const browser = require('../lib/browser');

/* 读容量提示的三个数字；重复任务提示不存在时 repeats 为 null */
const readCap = t => t.page.evaluate(() => {
  const txt = id => {
    const el = document.getElementById(id);
    return el ? el.textContent.trim() : null;
  };
  return { todo: txt('capTodo'), over: txt('capOver'), rep: txt('capRepeat') };
});

module.exports = {
  group: '14 · 容量提示（今日待办 · 逾期 · 一键挪走）',
  tests: [
    {
      name: '口径：今日/逾期只算一次性任务，重复任务单独提示，不计入 N/M',
      async fn() {
        const now = Date.now();
        const today = app.dayOffset(now, 0);
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 't1', title: '今日无时刻', deadline: today },
            { id: 't2', title: '今日零点', deadline: today, dlTime: '00:00' },
            { id: 'o1', title: '昨天', deadline: app.dayOffset(now, -1) },
            { id: 'o2', title: '前天', deadline: app.dayOffset(now, -2) },
            { id: 'f1', title: '明天', deadline: app.dayOffset(now, 1) },
            { id: 'n1', title: '无期限', deadline: '' },
            { id: 'r1', title: '每日', list: 'daily', deadline: today, repeat: { freq: 'daily', interval: 1 } },
            { id: 'r2', title: '每日零点', list: 'daily', deadline: today, dlTime: '00:00', repeat: { freq: 'daily', interval: 1 } }
          ]
        });
        try {
          const cap = await readCap(t);
          eq(cap.todo, '1', '今日待办只算 t1（t2 已过硬算逾期；重复任务不算）');
          eq(cap.over, '3', '逾期 = t2 + o1 + o2；重复任务不算');
          ok(cap.rep && cap.rep.includes('2'), '应单独提示 2 条重复任务，实际：' + cap.rep);

          /* 容量提示是统计条里的附加按钮，不能破坏原有 4 项统计 */
          eq(await t.page.locator('#statsBar .stat').count(), 4, '统计条仍应只有 4 项 .stat');
          eq(await t.page.locator('#statsBar #capHint').count(), 1, '容量提示应挂在统计条内');
          eq(t.errors.filter(e => e.startsWith('pageerror:')).length, 0, '不应出现未捕获的 JS 错误');
        } finally { await t.close(); }
      }
    },
    {
      name: '一键挪走：打开重排助手，默认勾选 = 今日 + 逾期；点应用之前不改数据',
      async fn() {
        const now = Date.now();
        const today = app.dayOffset(now, 0);
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 't1', title: '今天', deadline: today },
            { id: 'o1', title: '逾期一', deadline: app.dayOffset(now, -1) },
            { id: 'o2', title: '逾期二', deadline: app.dayOffset(now, -2) },
            { id: 'f1', title: '明天', deadline: app.dayOffset(now, 1) },
            { id: 'r1', title: '每日', list: 'daily', deadline: today, repeat: { freq: 'daily', interval: 1 } }
          ]
        });
        try {
          const cap = await readCap(t);
          eq(cap.todo, '1', '今日待办数');
          eq(cap.over, '2', '逾期数');

          const before = await t.state();
          const dl = id => before.tasks.core.find(x => x.id === id).deadline;

          await t.page.locator('#capHint').click();
          await t.page.waitForSelector('#modalRoot .overlay .rs-list', { timeout: 4000 });

          /* 默认勾选数必须等于容量提示的 N+M，否则两个数字互相打脸 */
          eq((await t.page.locator('#rs_count').textContent()).trim(), '已选 3 项', '默认勾选应等于 N+M');
          eq(await t.page.locator('#modalRoot .rs-row').count(), 4, '重排列表只列带截止的一次性任务');
          ok(!(await t.page.locator('#modalRoot .rs-list').textContent()).includes('每日'), '重复任务不应进重排列表');

          /* 「挪走」只是跳进助手，打开弹窗本身不能改数据 */
          const opened = await t.state();
          eq(opened.tasks.core.find(x => x.id === 'o1').deadline, dl('o1'), '打开弹窗不应改逾期任务');
          eq(opened.tasks.core.find(x => x.id === 'f1').deadline, app.dayOffset(now, 1), '未来任务不应被动到');

          await t.page.locator('#rs_apply').click();
          const st = await t.waitState(s => ['t1', 'o1', 'o2'].every(id => {
            const x = s.tasks.core.find(y => y.id === id);
            return x && x.deadline === today;
          }), '应用后应把已选项移到今天');
          eq(st.tasks.core.find(x => x.id === 'f1').deadline, app.dayOffset(now, 1), '未勾选的未来任务不应变');
          eq(st.tasks.daily.find(x => x.id === 'r1').deadline, today, '重复任务不应被重排改动');
        } finally { await t.close(); }
      }
    },
    {
      name: '数字实时更新；为 0 时照常显示 0，且不带阈值/警告判断',
      async fn() {
        const now = Date.now();
        const t = await app.open(browser.get(), {
          tasks: [{ id: 't1', title: '今天唯一', deadline: app.dayOffset(now, 0) }]
        });
        try {
          let cap = await readCap(t);
          eq(cap.todo, '1', '初始今日待办');
          eq(cap.over, '0', '初始逾期应为 0');
          eq(cap.rep, null, '没有重复任务时不应出现重复提示');

          await t.clickOp('t1', 'done');
          await t.waitState(s => s.tasks.completed.some(x => x.id === 't1'), '任务应完成并归档');

          cap = await readCap(t);
          eq(cap.todo, '0', '完成后今日待办应实时归零');
          eq(cap.over, '0', '逾期仍为 0');
          ok(await t.page.locator('#capHint').isVisible(), '数字为 0 时提示仍在，不隐藏');

          const cls = (await t.page.locator('#capHint').getAttribute('class')) || '';
          ok(!/warn|danger|alert|hot/.test(cls), '容量提示不应带阈值/警告样式，实际 class：' + cls);
          includes((await t.page.locator('#capHint').textContent()), '挪走', '应保留「挪走」入口');
          eq(t.errors.filter(e => e.startsWith('pageerror:')).length, 0, '不应出现未捕获的 JS 错误');
        } finally { await t.close(); }
      }
    }
  ]
};