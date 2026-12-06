'use strict';
/* 可视化任务区：四向连线端口 + 以光标为基准的缩放 */
const app = require('../lib/app');
const { ok, eq, near, arrayEq, includes } = require('../lib/harness');
const browser = require('../lib/browser');

const FLOW_SEED = {
  nodes: [
    { id: 'n1', taskId: 'k1', title: '', note: '', deadline: '', x: 80, y: 60, status: 'active' },
    { id: 'n2', taskId: null, title: '右侧节点', note: '', deadline: '', x: 560, y: 60, status: 'active' },
    { id: 'n3', taskId: null, title: '下方节点', note: '', deadline: '', x: 80, y: 430, status: 'active' },
    { id: 'nd', taskId: null, title: '已完成节点', note: '', deadline: '', x: 560, y: 430, status: 'done' }
  ],
  edges: [],
  scale: 1
};

async function openFlow(extra) {
  const t = await app.open(browser.get(), Object.assign({
    tasks: [{ id: 'k1', title: '关联任务', list: 'core' }],
    flow: JSON.parse(JSON.stringify(FLOW_SEED))
  }, extra || {}));
  await t.page.locator('.nav-item[data-view="flow"]').click();
  await t.page.waitForTimeout(380);
  return t;
}

/* 端口拖拽：从 fromSel 的中心拖到 toSel 的中心 */
async function dragPort(page, fromSel, toSel) {
  const a = await page.locator(fromSel).boundingBox();
  const b = await page.locator(toSel).boundingBox();
  ok(a && b, '找不到拖拽起点/终点：' + fromSel + ' → ' + toSel);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

/* 解析 edge 的 path 起止坐标 */
function pathEnds(d) {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  ok(nums.length >= 6, '路径数据不完整：' + d);
  return {
    start: { x: nums[0], y: nums[1] },
    end: { x: nums[nums.length - 2], y: nums[nums.length - 1] }
  };
}

module.exports = {
  group: '12 · 画布四向端口与光标锚定缩放',
  tests: [
    {
      name: '每个未完成任务点都有上/下/左/右四个连线端口，已完成节点没有端口',
      async fn() {
        const t = await openFlow();
        try {
          const sides = await t.page.locator('#canvas .fnode[data-id="n1"] .fn-port')
            .evaluateAll(els => els.map(e => e.dataset.side).sort());
          arrayEq(sides, ['bottom', 'left', 'right', 'top'], '四个端口的分布');
          eq(await t.page.locator('#canvas .fnode[data-id="n3"] .fn-port').count(), 4, '下方节点也应有 4 个端口');
          eq(await t.page.locator('#canvas .fnode[data-id="nd"] .fn-port').count(), 0, '已完成节点不应有端口');
        } finally { await t.close(); }
      }
    },
    {
      name: '从底部端口连到另一节点的左侧端口：连线记录两侧边缘，路径锚点落在对应边缘',
      async fn() {
        const t = await openFlow();
        try {
          await dragPort(t.page,
            '#canvas .fnode[data-id="n1"] .fn-port[data-side="bottom"]',
            '#canvas .fnode[data-id="n2"] .fn-port[data-side="left"]');
          const st = await t.waitState(s => s.flow.edges.length === 1, '端口拖拽未建立连线');
          const e = st.flow.edges[0];
          eq(e.from, 'n1', '起点');
          eq(e.to, 'n2', '终点');
          eq(e.fromSide, 'bottom', '起点边缘');
          eq(e.toSide, 'left', '终点边缘');

          const geom = await t.page.evaluate(() => {
            const g = id => {
              const el = document.querySelector(`#canvas .fnode[data-id="${id}"]`);
              return { w: el.offsetWidth, h: el.offsetHeight };
            };
            return { n1: g('n1'), n2: g('n2') };
          });
          const d = await t.page.locator('#canvas path.edge').first().getAttribute('d');
          const ends = pathEnds(d);
          near(ends.start.x, 80 + geom.n1.w / 2, 1.5, '起点应落在底部边缘中点 x');
          near(ends.start.y, 60 + geom.n1.h, 1.5, '起点应落在底部边缘 y');
          near(ends.end.x, 560, 1.5, '终点应落在左侧边缘 x');
          near(ends.end.y, 60 + geom.n2.h / 2, 1.5, '终点应落在左侧边缘中点 y');
        } finally { await t.close(); }
      }
    },
    {
      name: '拖到目标节点主体（不落在端口）时自动选最近边缘，箭头从对应边进入',
      async fn() {
        const t = await openFlow();
        try {
          /* 从 n1 右侧端口拖到正下方的 n3 中心：最近边缘应为「上边」还是「下边」由相对位置决定 */
          await dragPort(t.page,
            '#canvas .fnode[data-id="n1"] .fn-port[data-side="right"]',
            '#canvas .fnode[data-id="n3"] .fn-head');
          const st = await t.waitState(s => s.flow.edges.length === 1, '拖到节点主体未建立连线');
          const e = st.flow.edges[0];
          eq(e.fromSide, 'right', '起点边缘');
          eq(e.toSide, 'top', '从上方拖下来，应从上边进入');
          const geom = await t.page.evaluate(() => {
            const el = document.querySelector('#canvas .fnode[data-id="n3"]');
            return { w: el.offsetWidth, h: el.offsetHeight };
          });
          const d = await t.page.locator('#canvas path.edge').first().getAttribute('d');
          const ends = pathEnds(d);
          near(ends.end.x, 80 + geom.w / 2, 1.5, '终点应落在上边缘中点 x');
          near(ends.end.y, 430, 1.5, '终点应落在上边缘 y');
        } finally { await t.close(); }
      }
    },
    {
      name: '滚轮缩放以鼠标光标为基准：光标下的内容点缩放前后保持不动',
      async fn() {
        const t = await openFlow();
        try {
          const rect = await t.page.evaluate(() => {
            const c = document.querySelector('#canvas');
            const r = c.getBoundingClientRect();
            return { left: r.left, top: r.top, w: c.clientWidth, h: c.clientHeight, sl: c.scrollLeft, st: c.scrollTop, sy: window.scrollY };
          });
          const cx = Math.round(rect.left + rect.w * 0.68);
          const cy = Math.round(rect.top + rect.h * 0.62);
          const px = cx - rect.left, py = cy - rect.top;
          const c0x = (px + rect.sl) / 1, c0y = (py + rect.st) / 1;

          await t.page.mouse.move(cx, cy);
          await t.page.mouse.wheel(0, -200);
          await t.page.waitForTimeout(260);
          const a1 = await t.page.evaluate(() => {
            const c = document.querySelector('#canvas');
            return { sl: c.scrollLeft, st: c.scrollTop, label: document.querySelector('#zoomLbl').textContent, sy: window.scrollY };
          });
          const z1 = parseInt(a1.label, 10) / 100;
          ok(z1 > 1, '滚轮上滑应放大，实际：' + a1.label);
          near((px + a1.sl) / z1, c0x, 1.5, '放大后光标下的内容点 x 应保持不动');
          near((py + a1.st) / z1, c0y, 1.5, '放大后光标下的内容点 y 应保持不动');
          eq(a1.sy, rect.sy, '缩放时不应带动整页滚动');

          /* 再放大一次，锚点仍要稳 */
          await t.page.mouse.wheel(0, -200);
          await t.page.waitForTimeout(260);
          const a2 = await t.page.evaluate(() => {
            const c = document.querySelector('#canvas');
            return { sl: c.scrollLeft, st: c.scrollTop, label: document.querySelector('#zoomLbl').textContent };
          });
          const z2 = parseInt(a2.label, 10) / 100;
          ok(z2 > z1, '第二次滚轮应继续放大');
          near((px + a2.sl) / z2, c0x, 1.8, '第二次放大后 x 锚点');
          near((py + a2.st) / z2, c0y, 1.8, '第二次放大后 y 锚点');
        } finally { await t.close(); }
      }
    },
    {
      name: '缩放比例会随数据保存，刷新后仍保持；工具栏缩放以画布中心为基准',
      async fn() {
        const t = await openFlow();
        try {
          const rect = await t.page.evaluate(() => {
            const c = document.querySelector('#canvas');
            const r = c.getBoundingClientRect();
            return { left: r.left, top: r.top, w: c.clientWidth, h: c.clientHeight };
          });
          const cx = Math.round(rect.left + rect.w / 2);
          const cy = Math.round(rect.top + rect.h / 2);
          await t.page.mouse.move(cx, cy);
          await t.page.mouse.wheel(0, -300);
          await t.page.waitForTimeout(260);
          const zoomed = await t.page.evaluate(() => document.querySelector('#zoomLbl').textContent);
          ok(parseInt(zoomed, 10) > 100, '应先放大到 100% 以上，实际：' + zoomed);

          /* 工具栏无「光标」，以视口中心为基准：中心点下的内容也不应跑掉 */
          const before = await t.page.evaluate(() => {
            const c = document.querySelector('#canvas');
            const r = c.getBoundingClientRect();
            return { sl: c.scrollLeft, st: c.scrollTop, left: r.left, top: r.top, w: c.clientWidth, h: c.clientHeight };
          });
          const z0 = parseInt(zoomed, 10) / 100;
          const cpx = before.w / 2, cpy = before.h / 2;
          const ccx = (cpx + before.sl) / z0, ccy = (cpy + before.st) / z0;
          await t.page.locator('#zoomIn').click();
          await t.page.waitForTimeout(200);
          const after = await t.page.evaluate(() => {
            const c = document.querySelector('#canvas');
            return { sl: c.scrollLeft, st: c.scrollTop, label: document.querySelector('#zoomLbl').textContent };
          });
          const z1 = parseInt(after.label, 10) / 100;
          near(z1, z0 + 0.1, 0.021, '工具栏「＋」应放大 10%');
          near((cpx + after.sl) / z1, ccx, 2, '工具栏放大后中心内容点 x');
          near((cpy + after.st) / z1, ccy, 2, '工具栏放大后中心内容点 y');

          /* 刷新后缩放比例保持（存在 state.flow.scale 里） */
          await t.page.reload({ waitUntil: 'load' });
          await t.page.waitForSelector('#statsBar .stat', { timeout: 8000 });
          await t.page.waitForTimeout(300);
          const label = await t.page.locator('#zoomLbl').textContent();
          includes(label, after.label.replace('%', ''), '刷新后应恢复上次的缩放比例');
        } finally { await t.close(); }
      }
    }
  ]
};