'use strict';
/* 本轮新增：列表任务区横向排布 + 删除任务后画布不留空白任务点 */
const app = require('../lib/app');
const { ok, eq, includes } = require('../lib/harness');
const browser = require('../lib/browser');

/* 取一组元素的屏幕矩形，用于判断排布方向 */
async function rects(locator) {
  return locator.evaluateAll(els => els.map(el => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width) };
  }));
}

module.exports = {
  group: '10 · 列表横向布局与画布节点清理',
  tests: [
    {
      name: '任务区横向并排（顶部对齐、从左到右），任务区内的任务仍纵向排列',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [
            { id: 'w1', title: '周任务 A', list: 'weekly' },
            { id: 'w2', title: '周任务 B', list: 'weekly' },
            { id: 'c1', title: '核心任务', list: 'core' }
          ]
        });
        try {
          eq(await t.page.locator('.modules-row').count(), 1, '应存在横向容器 .modules-row');
          const dir = await t.page.locator('.modules-row').evaluate(el => getComputedStyle(el).flexDirection);
          eq(dir, 'row', '任务区容器的排列方向');

          const mods = await rects(t.page.locator('#modules .module'));
          eq(mods.length, 2, '有任务的模块数（weekly + core）');
          ok(mods.every(m => Math.abs(m.top - mods[0].top) <= 1), '各任务区应顶部对齐（同一横排），实际：' + JSON.stringify(mods));
          ok(mods[1].left > mods[0].left, '第二个任务区应在第一个的右侧，实际：' + JSON.stringify(mods));

          /* 同一任务区内：两张卡片左对齐、纵向递增 */
          const cards = await rects(t.page.locator('.module[data-list="weekly"] .task'));
          eq(cards.length, 2, 'weekly 模块内的卡片数');
          ok(Math.abs(cards[1].left - cards[0].left) <= 1, '任务区内的卡片应左对齐（同一列），实际：' + JSON.stringify(cards));
          ok(cards[1].top > cards[0].top, '任务区内的卡片应纵向排列（第二张在下方），实际：' + JSON.stringify(cards));
        } finally { await t.close(); }
      }
    },
    {
      name: '删除任务：画布上由它生成的任务点与连线一并删除，不留空白板块',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'k1', title: '要从画布消失的任务', list: 'core' }],
          flow: {
            nodes: [
              /* 关联任务的任务点：标题/备注一直是从任务实时读的，种子留空符合真实数据 */
              { id: 'n1', taskId: 'k1', title: '', note: '', deadline: '', x: 60, y: 40, status: 'active' },
              { id: 'n2', taskId: null, title: '独立任务点', note: '', deadline: '', x: 320, y: 40, status: 'active' }
            ],
            edges: [{ id: 'e1', from: 'n1', to: 'n2' }],
            scale: 1
          }
        });
        try {
          await t.clickOp('k1', 'del');
          await t.page.waitForSelector('#modalRoot .overlay');
          const msg = await t.page.locator('#modalRoot .modal-bd').textContent();
          includes(msg, '画布上有 1 个', '删除确认框应提示画布上的关联任务点会一并删除');
          await t.page.locator('#modalRoot [data-ok]').click();

          const st = await t.waitState(s => s.tasks.core.length === 0, '任务删除未落盘');
          eq(st.flow.nodes.length, 1, '画布应只剩 1 个独立任务点');
          eq(st.flow.nodes[0].id, 'n2', '留下的是独立任务点 n2');
          eq(st.flow.edges.length, 0, '指向被删节点的连线应一起清掉');

          await t.page.locator('.nav-item[data-view="flow"]').click();
          await t.page.waitForTimeout(200);
          eq(await t.page.locator('#canvas .fnode').count(), 1, '画布上只应渲染 1 个任务点');
          const titles = await t.page.locator('#canvas .fnode .fn-title').allTextContents();
          eq(titles.length, 1, '任务点标题数');
          eq(titles[0].trim(), '独立任务点', '保留的任务点标题');
          ok(titles.every(x => x.trim() !== ''), '画布上不应出现空标题（未命名）板块');
        } finally { await t.close(); }
      }
    },
    {
      name: '打开旧数据时清理历史残留的空白任务点（任务早已删除）',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'k2', title: '还活着的任务', list: 'core' }],
          flow: {
            nodes: [
              { id: 'ghost1', taskId: 'gone', title: '', note: '', deadline: '', x: 40, y: 40, status: 'active' },
              { id: 'ghost2', taskId: 'gone2', title: '', note: '', deadline: '', x: 280, y: 40, status: 'active' },
              { id: 'alive', taskId: 'k2', title: '', note: '', deadline: '', x: 520, y: 40, status: 'active' }
            ],
            edges: [
              { id: 'g-e1', from: 'ghost1', to: 'ghost2' },
              { id: 'g-e2', from: 'ghost2', to: 'alive' }
            ],
            scale: 1
          }
        });
        try {
          /* 触发一次保存（切视图会写 ui.view），此时读到的应是清理后的状态 */
          await t.page.locator('.nav-item[data-view="flow"]').click();
          const st = await t.waitState(s => s.flow.nodes.length === 1, '孤儿任务点未被清理');
          eq(st.flow.nodes[0].id, 'alive', '只保留关联任务仍存在的任务点');
          eq(st.flow.edges.length, 0, '落在孤儿节点上的连线应清掉');

          await t.page.waitForTimeout(200);
          eq(await t.page.locator('#canvas .fnode').count(), 1, '画布上只应渲染活着的任务点');
          eq((await t.page.locator('#canvas .fn-title').textContent()).trim(), '还活着的任务', '保留任务点的标题');
          eq(await t.page.locator('.task[data-id="k2"]').count(), 1, '任务本身不应受影响');
        } finally { await t.close(); }
      }
    }
  ]
};