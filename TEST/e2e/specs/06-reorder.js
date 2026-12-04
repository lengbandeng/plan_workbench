'use strict';
const app = require('../lib/app');
const { ok, eq, includes } = require('../lib/harness');
const browser = require('../lib/browser');

const openResched = async t => {
  await t.page.locator('#btnResched').click();
  await t.page.waitForSelector('#rs_count', { timeout: 4000 });
};

module.exports = {
  group: '06 · 重排助手与顺延基准',
  tests: [
    {
      name: '默认勾选 = 逾期 + 今天，未来任务不勾',
      async fn() {
        const now = Date.now();
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'over', title: '逾期', deadline: app.dayOffset(now, -1) },
            { id: 'today', title: '今天', deadline: app.dayOffset(now, 0) },
            { id: 'tom', title: '明天', deadline: app.dayOffset(now, 1) },
            { id: 'far', title: '五天后', deadline: app.dayOffset(now, 5) }
          ]
        });
        try {
          await openResched(t);
          eq((await t.page.locator('#rs_count').textContent()).trim(), '已选 2 项', '默认应勾 2 项');
          eq(await t.page.locator('.rs-check.on').count(), 2, '高亮勾选数');
          eq(await t.page.locator('.rs-row').count(), 4, '列表应有 4 行（只列带截止日期的）');
        } finally { await t.close(); }
      }
    },
    {
      name: '改到指定日期（明天）：只影响已勾选项',
      async fn() {
        const now = Date.now();
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'over', title: '逾期', deadline: app.dayOffset(now, -1) },
            { id: 'today', title: '今天', deadline: app.dayOffset(now, 0) },
            { id: 'far', title: '五天后', deadline: app.dayOffset(now, 5) }
          ]
        });
        try {
          await openResched(t);
          await t.page.locator('#rs_targets [data-t="tomorrow"]').click();
          await t.page.locator('#rs_apply').click();

          const st = await t.waitState(s => s.tasks.core.some(x => x.id === 'over' && x.deadline === app.dayOffset(now, 1)), '重排未生效');
          const byId = id => st.tasks.core.find(x => x.id === id);
          const tomorrow = app.dayOffset(now, 1);
          eq(byId('over').deadline, tomorrow, '逾期任务应改到明天');
          eq(byId('today').deadline, tomorrow, '今天任务应改到明天');
          eq(byId('far').deadline, app.dayOffset(now, 5), '未勾选的未来任务不应变');
        } finally { await t.close(); }
      }
    },
    {
      name: '顺延基准：逾期从今天算，未来从原 DDL 算；一次撤销全部还原',
      async fn() {
        const now = Date.now();
        const overOrig = app.dayOffset(now, -1);
        const futOrig = app.dayOffset(now, 5);
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'over', title: '逾期', deadline: overOrig },
            { id: 'fut', title: '未来', deadline: futOrig }
          ]
        });
        try {
          await openResched(t);
          await t.page.locator('#rs_all').click();   // 第一次：清空默认勾选
          await t.page.locator('#rs_all').click();   // 第二次：全选
          eq((await t.page.locator('#rs_count').textContent()).trim(), '已选 2 项', '全选后应 2 项');
          await t.page.locator('[data-shift="3"]').click();

          const st = await t.waitState(s => s.tasks.core.every(x => x.deadline !== overOrig && x.deadline !== futOrig), '顺延未生效');
          const byId = id => st.tasks.core.find(x => x.id === id);
          eq(byId('over').deadline, app.dayOffset(now, 3), '逾期任务应从今天起算 +3 天');
          eq(byId('fut').deadline, app.dayOffset(now, 8), '未来任务应从原 DDL 起算 +3 天');

          await t.page.locator('#btnUndo').click();
          const back = await t.waitState(s => s.tasks.core.some(x => x.id === 'fut' && x.deadline === futOrig), '撤销未还原');
          eq(back.tasks.core.find(x => x.id === 'over').deadline, overOrig, '逾期任务应还原');
          eq(back.tasks.core.find(x => x.id === 'fut').deadline, futOrig, '未来任务应还原');
        } finally { await t.close(); }
      }
    },
    {
      name: '「逾期全部移到今天」只动逾期任务',
      async fn() {
        const now = Date.now();
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'o1', title: '逾期一', deadline: app.dayOffset(now, -1) },
            { id: 'o2', title: '逾期二', deadline: app.dayOffset(now, -4) },
            { id: 'f1', title: '未来的', deadline: app.dayOffset(now, 6) }
          ]
        });
        try {
          await openResched(t);
          await t.page.locator('#rs_overdue').click();
          const st = await t.waitState(s => s.tasks.core.filter(x => x.deadline === app.dayOffset(now, 0)).length === 2, '逾期归并未生效');
          eq(st.tasks.core.find(x => x.id === 'f1').deadline, app.dayOffset(now, 6), '未来任务不应被移动');
        } finally { await t.close(); }
      }
    },
    {
      name: '一个都不勾就点应用 → 给出提示且不改数据',
      async fn() {
        const now = Date.now();
        const orig = app.dayOffset(now, -1);
        const t = await app.open(browser.get(), { tasks: [{ id: 'over', title: '逾期', deadline: orig }] });
        try {
          await openResched(t);
          await t.page.locator('.rs-row[data-id="over"]').click();   // 取消唯一勾选
          eq((await t.page.locator('#rs_count').textContent()).trim(), '已选 0 项', '应清空勾选');
          await t.page.locator('#rs_apply').click();
          await t.page.waitForTimeout(120);
          includes(await t.page.locator('#toast').textContent(), '请先勾选', '应提示先勾选');
          const st = await t.state();
          eq(st.tasks.core[0].deadline, orig, '数据不应被修改');
        } finally { await t.close(); }
      }
    },
    {
      name: '卡片上的「顺延」按钮 +1 天并支持撤销',
      async fn() {
        const now = Date.now();
        const orig = app.dayOffset(now, 5);
        const t = await app.open(browser.get(), { tasks: [{ id: 'k', title: '顺延我', deadline: orig }] });
        try {
          await t.clickOp('k', 'shift');
          const st = await t.waitState(s => s.tasks.core[0].deadline !== orig, '顺延未生效');
          eq(st.tasks.core[0].deadline, app.dayOffset(now, 6), '应从原 DDL 起算 +1 天');
          await t.page.locator('#btnUndo').click();
          const back = await t.waitState(s => s.tasks.core[0].deadline === orig, '撤销未生效');
          eq(back.tasks.core[0].deadline, orig, '应还原');
        } finally { await t.close(); }
      }
    }
  ]
};