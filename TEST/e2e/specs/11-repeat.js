'use strict';
/* 重复任务：每天 / 每周X / 每月N日 / 自定义间隔；计时口径与周期重置 */
const app = require('../lib/app');
const { ok, eq, includes } = require('../lib/harness');
const browser = require('../lib/browser');

/* ── 本地日期工具（与页面同用系统时区） ── */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => ymd(new Date());
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); }
function addDaysTo(dateStr, n) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(dateStr);
  const d = new Date(+m[1], +m[2] - 1, +m[3]); d.setDate(d.getDate() + n); return ymd(d);
}
/* 从某个日期起，最近的星期 w（含该日） */
function snapWeekday(dateStr, w) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(dateStr);
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  d.setDate(d.getDate() + ((w - d.getDay() + 7) % 7));
  return ymd(d);
}
/* 不早于今天的最近一周的星期 w（含今天） */
function nextWeekday(w) { const d = new Date(); d.setDate(d.getDate() + ((w - d.getDay() + 7) % 7)); return ymd(d); }
/* 本周（周一起算）的星期 w，可能已经过去 */
function thisWeekDay(w) { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + (w + 6) % 7); return ymd(d); }
function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); }
/* 不早于今天的最近一个「N 日」 */
function nextMonthDay(md) {
  const now = new Date();
  const cur = new Date(now.getFullYear(), now.getMonth(), Math.min(md, daysInMonth(now.getFullYear(), now.getMonth())));
  if (ymd(cur) >= ymd(now)) return ymd(cur);
  const nxt = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return ymd(new Date(nxt.getFullYear(), nxt.getMonth(), Math.min(md, daysInMonth(nxt.getFullYear(), nxt.getMonth()))));
}
function addMonths(dateStr, n, md) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(dateStr);
  const base = new Date(+m[1], +m[2] - 1, 1);
  const d = new Date(base.getFullYear(), base.getMonth() + n, 1);
  return ymd(new Date(d.getFullYear(), d.getMonth(), Math.min(md, daysInMonth(d.getFullYear(), d.getMonth()))));
}

async function newRepeatTask(t, title, pick) {
  await t.page.locator('#btnNewTask').click();
  await t.page.locator('#f_title').fill(title);
  await pick();
  await t.page.locator('[data-save]').click();
  return t.waitState(s => (s.tasks.core || []).some(x => x.title === title), '重复任务未落盘：' + title);
}

module.exports = {
  group: '11 · 重复任务（每天 / 每周X / 每月N日 / 自定义）',
  tests: [
    {
      name: '每天：截止=今天，卡片有「每天」徽标；完成一次滚到明天且不归档',
      async fn() {
        const today = todayStr(), tomorrow = addDays(1);
        const t = await app.open(browser.get(), {});
        try {
          const st = await newRepeatTask(t, '每日单词', async () => {
            await t.page.locator('#f_rep_modes [data-rep="daily"]').click();
          });
          const task = st.tasks.core.find(x => x.title === '每日单词');
          eq(task.repeat.freq, 'daily', '重复频率');
          eq(task.repeat.interval, 1, '默认间隔应为 1');
          eq(task.deadline, today, '每天重复任务的首次到期应为今天');
          eq(task.dlTime, '', '未填具体时刻时应留空（按当天 23:59 计算）');
          includes(await t.page.locator(`.task[data-id="${task.id}"] .badge.rep`).textContent(), '每天', '卡片重复徽标');

          await t.clickOp(task.id, 'done');
          const st2 = await t.waitState(s => {
            const x = (s.tasks.core || []).find(y => y.id === task.id);
            return x && x.doneCount === 1 && x.deadline === tomorrow;
          }, '完成一次后截止时间应滚到明天');
          eq(st2.tasks.completed.length, 0, '重复任务完成一次不归档到「已完成」');
          eq(st2.tasks.core.find(x => x.id === task.id).deadline, tomorrow, '下一次到期');

          /* 完成一次也进撤销栈：Ctrl+Z 回到完成前 */
          await t.page.keyboard.press('Control+z');
          const st3 = await t.waitState(s => {
            const x = (s.tasks.core || []).find(y => y.id === task.id);
            return x && x.deadline === today && !x.doneCount;
          }, '撤销后应回到完成前的截止时间');
          eq(st3.tasks.core.find(x => x.id === task.id).deadline, today, '撤销应还原本次到期');
        } finally { await t.close(); }
      }
    },
    {
      name: '每周三：截止吸附到最近的周三；完成一次滚到下周同一星期',
      async fn() {
        const wed = nextWeekday(3), nextWed = addDaysTo(wed, 7);
        const t = await app.open(browser.get(), {});
        try {
          const st = await newRepeatTask(t, '每周三复盘', async () => {
            await t.page.locator('#f_rep_modes [data-rep="weekly"]').click();
            await t.page.locator('#f_rep_body .rep-wd button[data-wd="3"]').click();
          });
          const task = st.tasks.core.find(x => x.title === '每周三复盘');
          eq(task.repeat.freq, 'weekly', '重复频率');
          eq(task.repeat.weekday, 3, '记录星期几');
          eq(task.deadline, wed, '截止应吸附到最近的周三');
          includes(await t.page.locator(`.task[data-id="${task.id}"] .badge.rep`).textContent(), '每周三', '卡片重复徽标');

          await t.clickOp(task.id, 'done');
          const st2 = await t.waitState(s => {
            const x = (s.tasks.core || []).find(y => y.id === task.id);
            return x && x.doneCount === 1;
          }, '每周任务完成后应滚到下周');
          eq(st2.tasks.core.find(x => x.id === task.id).deadline, nextWed, '下一次到期应为下周同一星期');
          eq(st2.tasks.completed.length, 0, '不归档');
        } finally { await t.close(); }
      }
    },
    {
      name: '每月 15 日：截止吸附到 15 日；完成一次滚到下个月同一天',
      async fn() {
        const target = nextMonthDay(15), next = addMonths(target, 1, 15);
        const t = await app.open(browser.get(), {});
        try {
          const st = await newRepeatTask(t, '每月交表', async () => {
            await t.page.locator('#f_rep_modes [data-rep="monthly"]').click();
            await t.page.locator('#f_rep_body #f_rep_md').fill('15');
          });
          const task = st.tasks.core.find(x => x.title === '每月交表');
          eq(task.repeat.freq, 'monthly', '重复频率');
          eq(task.repeat.monthDay, 15, '记录每月几号');
          eq(task.deadline, target, '截止应吸附到最近的 15 日');
          includes(await t.page.locator(`.task[data-id="${task.id}"] .badge.rep`).textContent(), '每月 15 日', '卡片重复徽标');

          await t.clickOp(task.id, 'done');
          const st2 = await t.waitState(s => {
            const x = (s.tasks.core || []).find(y => y.id === task.id);
            return x && x.doneCount === 1;
          }, '每月任务完成后应滚到下个月');
          eq(st2.tasks.core.find(x => x.id === task.id).deadline, next, '下一次到期应为下个月同一天');
        } finally { await t.close(); }
      }
    },
    {
      name: '自定义「每 2 周周一」：间隔与星期都生效，完成一次滚 14 天',
      async fn() {
        const mon = nextWeekday(1), after = addDaysTo(mon, 14);
        const t = await app.open(browser.get(), {});
        try {
          const st = await newRepeatTask(t, '双周例会', async () => {
            await t.page.locator('#f_rep_modes [data-rep="custom"]').click();
            await t.page.locator('#f_rep_body #f_rep_freq').selectOption('weekly');
            await t.page.locator('#f_rep_body #f_rep_interval').fill('2');
            await t.page.locator('#f_rep_body .rep-wd button[data-wd="1"]').click();
          });
          const task = st.tasks.core.find(x => x.title === '双周例会');
          eq(task.repeat.freq, 'weekly', '频率');
          eq(task.repeat.interval, 2, '自定义间隔');
          eq(task.repeat.weekday, 1, '自定义星期');
          eq(task.deadline, mon, '截止应吸附到最近的周一');
          includes(await t.page.locator(`.task[data-id="${task.id}"] .badge.rep`).textContent(), '每 2 周', '卡片应说明自定义周期');

          await t.clickOp(task.id, 'done');
          const st2 = await t.waitState(s => {
            const x = (s.tasks.core || []).find(y => y.id === task.id);
            return x && x.doneCount === 1;
          }, '自定义重复完成后应前进一个周期');
          eq(st2.tasks.core.find(x => x.id === task.id).deadline, after, '下一次到期应 +14 天');
        } finally { await t.close(); }
      }
    },
    {
      name: '错过周期不堆积：打开页面时自动补到当前周期（每天/每周/每月各一条）',
      async fn() {
        const today = todayStr();
        /* 每周任务的重置边界是「周一」：本周周三即使已经过去，也算本周期内（显示逾期），不提前跳到下周 */
        const thisWed = thisWeekDay(3);
        const lastWeekWed = addDaysTo(thisWed, -7);
        const now = new Date();
        const thisMonth15 = ymd(new Date(now.getFullYear(), now.getMonth(), 15));
        const lastMonth15 = ymd(new Date(now.getFullYear(), now.getMonth() - 1, 15));
        const t = await app.open(browser.get(), {
          tasks: [
            /* 3 天前就该做的每日任务 */
            { id: 'd1', title: '每日', list: 'daily', deadline: addDays(-3), repeat: { freq: 'daily', interval: 1 } },
            /* 上一周的每周三（已经翻过一个周期） */
            { id: 'w1', title: '每周', list: 'weekly', deadline: lastWeekWed, repeat: { freq: 'weekly', interval: 1, weekday: 3 } },
            /* 上个月 15 日 */
            { id: 'm1', title: '每月', list: 'monthly', deadline: lastMonth15, repeat: { freq: 'monthly', interval: 1, monthDay: 15 } }
          ]
        });
        try {
          const st = await t.waitState(s => {
            const d = (s.tasks.daily || []).find(x => x.id === 'd1');
            const w = (s.tasks.weekly || []).find(x => x.id === 'w1');
            const m = (s.tasks.monthly || []).find(x => x.id === 'm1');
            return d && w && m && d.deadline === today && w.deadline === thisWed && m.deadline === thisMonth15;
          }, '过期周期应自动补到当前周期');
          eq(st.tasks.daily.length, 1, '每日任务不应因错过而复制成多条');
          eq(st.tasks.weekly.length, 1, '每周任务不应复制');
          eq(st.tasks.monthly.length, 1, '每月任务不应复制');
          eq(st.tasks.completed.length, 0, '错过的周期不产生逾期归档');
        } finally { await t.close(); }
      }
    },
    {
      name: '重复任务「跳过」推后一次；重排助手排除重复任务并提示',
      async fn() {
        const today = todayStr(), tomorrow = addDays(1);
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'r1', title: '每日习惯', list: 'daily', deadline: today, repeat: { freq: 'daily', interval: 1 } },
            { id: 'n1', title: '普通任务', list: 'core', deadline: tomorrow }
          ]
        });
        try {
          await t.clickOp('r1', 'skip');
          const st = await t.waitState(s => {
            const x = (s.tasks.daily || []).find(y => y.id === 'r1');
            return x && x.deadline === tomorrow;
          }, '「跳过」应推后一次');
          eq(st.tasks.daily.find(x => x.id === 'r1').doneCount, undefined, '「跳过」不计为完成');
          eq(st.tasks.completed.length, 0, '「跳过」不归档');

          await t.page.locator('#btnResched').click();
          await t.page.waitForSelector('#modalRoot .overlay .rs-list');
          eq(await t.page.locator('#modalRoot .rs-row').count(), 1, '重排列表只应包含普通任务');
          const note = await t.page.locator('#modalRoot .modal-note').first().textContent();
          includes(note, '重复任务（1 项）', '重排弹窗应说明重复任务不参与');
          includes(await t.page.locator('#modalRoot .rs-list').textContent(), '普通任务', '普通任务仍在重排列表里');
        } finally { await t.close(); }
      }
    },
    {
      name: '编辑任务：可以从普通任务改成重复，也可以再取消重复',
      async fn() {
        const tomorrow = addDays(1);
        const fri = snapWeekday(tomorrow, 5);
        const t = await app.open(browser.get(), {});
        try {
          /* 先建一个普通任务 */
          await t.page.locator('#btnNewTask').click();
          await t.page.locator('#f_title').fill('临时任务');
          await t.page.locator('#f_quickdate [data-q="1"]').click();
          await t.page.locator('[data-save]').click();
          let st = await t.waitState(s => (s.tasks.core || []).some(x => x.title === '临时任务'), '普通任务未落盘');
          let task = st.tasks.core.find(x => x.title === '临时任务');
          eq(task.repeat, null, '普通任务不应有重复规则');

          /* 改成每周五 */
          await t.clickOp(task.id, 'edit');
          await t.page.locator('#f_rep_modes [data-rep="weekly"]').click();
          await t.page.locator('#f_rep_body .rep-wd button[data-wd="5"]').click();
          await t.page.locator('[data-save]').click();
          st = await t.waitState(s => {
            const x = (s.tasks.core || []).find(y => y.id === task.id);
            return x && x.repeat && x.repeat.weekday === 5;
          }, '改成每周五未生效');
          task = st.tasks.core.find(x => x.id === task.id);
          eq(task.deadline, fri, '改成每周重复后截止应吸附到最近的周五');

          /* 再取消重复：日期保持不动 */
          await t.clickOp(task.id, 'edit');
          await t.page.locator('#f_rep_modes [data-rep="none"]').click();
          await t.page.locator('[data-save]').click();
          st = await t.waitState(s => {
            const x = (s.tasks.core || []).find(y => y.id === task.id);
            return x && !x.repeat;
          }, '取消重复未生效');
          eq(st.tasks.core.find(x => x.id === task.id).deadline, fri, '取消重复不应改变当前截止日期');
          eq(await t.page.locator(`.task[data-id="${task.id}"] .badge.rep`).count(), 0, '取消重复后卡片不应再有 🔁 徽标');
        } finally { await t.close(); }
      }
    }
  ]
};
