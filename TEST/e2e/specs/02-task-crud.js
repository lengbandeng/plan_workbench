'use strict';
const app = require('../lib/app');
const { ok, eq } = require('../lib/harness');
const browser = require('../lib/browser');

module.exports = {
  group: '02 · 任务增删改与完成/恢复',
  tests: [
    {
      name: '新建任务：落到指定模块，字段完整',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        try {
          const tomorrow = app.dayOffset(t.nowMs, 1);
          await t.page.locator('#btnNewTask').click();
          await t.page.locator('#f_title').fill('写回归测试');
          await t.page.locator('#f_note').fill('备注一行');
          await t.page.locator('#f_deadline').fill(tomorrow);
          await t.page.locator('#f_list').selectOption('weekly');
          await t.page.locator('[data-save]').click();

          eq(await t.page.locator('.module[data-list="weekly"] .task').count(), 1, 'weekly 模块里的卡片数');
          eq((await t.page.locator('.module[data-list="weekly"] .t-title').textContent()).trim(), '写回归测试', '卡片标题');

          const st = await t.waitState(s => s.tasks.weekly.length === 1, 'weekly 未写入');
          const task = st.tasks.weekly[0];
          eq(task.title, '写回归测试', '标题');
          eq(task.note, '备注一行', '备注');
          eq(task.deadline, tomorrow, '截止日期');
          eq(task.dlTime, '', '未填时刻应为空串');
          ok(task.id, '缺少 id');
          ok(task.createdAt, '缺少 createdAt');
        } finally { await t.close(); }
      }
    },
    {
      name: '完成：归档到已完成，统计同步（active-1 / done+1）',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'k1', title: '待完成', deadline: app.dayOffset(Date.now(), 2) }]
        });
        try {
          eq((await t.stats()).active, 1, '完成前 active');
          await t.clickOp('k1', 'done');

          eq(await t.page.locator('.module[data-list="completed"] .task').count(), 1, '已完成模块卡片数');
          eq(await t.page.locator('.module[data-list="core"] .task').count(), 0, 'core 模块应清空');
          const s = await t.stats();
          eq(s.active, 0, '完成后 active');
          eq(s.done, 1, '完成后 done');

          const st = await t.waitState(x => x.tasks.completed.length === 1, '已完成未落盘');
          eq(st.tasks.completed[0].origin, 'core', '应记录原模块');
          ok(st.tasks.completed[0].doneAt, '应记录完成时间');
        } finally { await t.close(); }
      }
    },
    {
      name: '恢复：从已完成的卡片点勾选框，回到原模块',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'k1', title: '来回折腾', deadline: app.dayOffset(Date.now(), 2), list: 'urgent' }]
        });
        try {
          await t.clickOp('k1', 'done');
          await t.page.locator('.task[data-id="k1"] .t-check').click();

          eq(await t.page.locator('.module[data-list="urgent"] .task').count(), 1, '应回到原模块 urgent');
          eq(await t.page.locator('.module[data-list="completed"] .task').count(), 0, '已完成模块应清空');
          const s = await t.stats();
          eq(s.active, 1, 'active');
          eq(s.done, 0, 'done');

          const st = await t.waitState(x => x.tasks.urgent.length === 1, '恢复未落盘');
          eq(st.tasks.completed.length, 0, 'state 已完成应为空');
        } finally { await t.close(); }
      }
    },
    {
      name: '删除：取消确认后任务还在',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [{ id: 'k1', title: '别删我' }] });
        try {
          await t.clickOp('k1', 'del');
          await t.confirmDialog(false);
          eq(await t.page.locator('.task[data-id="k1"]').count(), 1, '取消删除后任务应保留');
          const st = await t.state();
          eq(st.tasks.core.length, 1, 'state 里也应保留');
        } finally { await t.close(); }
      }
    },
    {
      name: '删除 + 撤销：一次 Ctrl+Z 完整还原',
      async fn() {
        const dl = app.dayOffset(Date.now(), 3);
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'k1', title: '删了要能回来', deadline: dl, note: '带备注' }]
        });
        try {
          await t.clickOp('k1', 'del');
          await t.confirmDialog(true);
          eq(await t.page.locator('.task[data-id="k1"]').count(), 0, '确认后任务应消失');
          await t.waitState(s => s.tasks.core.length === 0, '删除未落盘');

          await t.page.locator('#btnUndo').click();

          eq(await t.page.locator('.task[data-id="k1"]').count(), 1, '撤销后任务应回来');
          const st = await t.waitState(s => s.tasks.core.length === 1, '撤销未落盘');
          eq(st.tasks.core[0].title, '删了要能回来', '标题一致');
          eq(st.tasks.core[0].note, '带备注', '备注一致');
          eq(st.tasks.core[0].deadline, dl, '截止日期一致');
        } finally { await t.close(); }
      }
    },
    {
      name: '编辑：改标题不动模块与截止日期',
      async fn() {
        const dl = app.dayOffset(Date.now(), 4);
        const t = await app.open(browser.get(), { tasks: [{ id: 'k1', title: '旧标题', deadline: dl }] });
        try {
          await t.clickOp('k1', 'edit');
          await t.page.locator('#f_title').fill('新标题');
          await t.page.locator('[data-save]').click();

          eq((await t.page.locator('.task[data-id="k1"] .t-title').textContent()).trim(), '新标题', '卡片标题');
          const st = await t.waitState(s => s.tasks.core[0] && s.tasks.core[0].title === '新标题', '编辑未落盘');
          eq(st.tasks.core.length, 1, '不应多出任务');
          eq(st.tasks.core[0].deadline, dl, '截止日期不应变');
        } finally { await t.close(); }
      }
    }
  ]
};