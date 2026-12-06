'use strict';
/* 应用辅助层：启动 Edge、注入种子数据、读写状态、常用交互封装 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { pathToFileURL } = require('url');

const TEST_DIR = path.resolve(__dirname, '..', '..');            // …\TEST
const PROJECT_ROOT = path.resolve(TEST_DIR, '..');               // 项目根
/* E2E_APP 可指向任意副本，用于"变异测试"：故意改坏一份代码，确认测试会红 */
const TEST_APP = process.env.E2E_APP ? path.resolve(process.env.E2E_APP) : path.join(TEST_DIR, 'index.html');
const PROD_APP = path.join(PROJECT_ROOT, 'index.html');
const TEST_URL = pathToFileURL(TEST_APP).href;
const PROD_URL = pathToFileURL(PROD_APP).href;

const KEY_TEST = 'onionPlan.state.v2.test';
const KEY_PROD = 'onionPlan.state.v2';

/* ── 定位 playwright：本机没有装全局 npm 包，逐个候选路径找 ── */
function resolvePlaywright() {
  const tried = [];
  const add = p => { if (p) tried.push(p); };
  if (process.env.NODE_PATH) {
    for (const d of process.env.NODE_PATH.split(path.delimiter)) add(path.join(d, 'playwright'));
  }
  const npxRoot = path.join(os.homedir(), '.cache', 'TeleAgent', 'npm-cache', '_npx');
  if (fs.existsSync(npxRoot)) {
    for (const d of fs.readdirSync(npxRoot)) add(path.join(npxRoot, d, 'node_modules', 'playwright'));
  }
  add(path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'node_modules', 'playwright'));
  add(path.join(os.homedir(), 'AppData', 'Local', 'npm', 'node_modules', 'playwright'));
  for (const p of tried) {
    try { if (fs.existsSync(p)) return require(p); } catch (e) { /* 继续找 */ }
  }
  try { return require('playwright'); } catch (e) { /* 落到下面 */ }
  throw new Error('找不到 playwright 包。已尝试：\n  ' + tried.join('\n  '));
}

/* ── 日期工具 ── */
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const ymdhm = d => `${ymd(d)} ${hm(d)}`;
function dayOffset(baseMs, n) { const d = new Date(baseMs); d.setDate(d.getDate() + n); return ymd(d); }
function dateTimeAfter(baseMs, ms) { const d = new Date(baseMs + ms); return { deadline: ymd(d), dlTime: hm(d) }; }

/* ── 种子状态构造 ── */
function buildState(opt) {
  const nowMs = opt.nowMs || Date.now();
  const createdAt = ymdhm(new Date(nowMs - 10 * 86400000));
  const st = {
    version: 1,
    ui: { view: 'list' },
    tasks: { monthly: [], weekly: [], daily: [], core: [], urgent: [], completed: [] },
    flow: { nodes: [], edges: [], scale: 1 },
    dailyFlow: { nodes: [], edges: [], scale: 1 }
  };
  const mk = t => {
    const o = {
      id: t.id,
      title: t.title || t.id,
      note: t.note || '',
      deadline: t.deadline || '',
      dlTime: t.dlTime || '',
      createdAt: t.createdAt || createdAt,
      list: t.list || 'core'
    };
    /* 重复任务种子：repeat / lastDone / doneCount 要原样保留，否则测不了重复规则 */
    if (t.repeat) o.repeat = JSON.parse(JSON.stringify(t.repeat));
    if (t.lastDone) o.lastDone = t.lastDone;
    if (t.doneCount != null) o.doneCount = t.doneCount;
    return o;
  };
  for (const t of opt.tasks || []) st.tasks[t.list || 'core'].push(mk(t));
  for (const t of opt.completed || []) {
    const task = mk(t);
    task.origin = task.list; task.list = 'core'; task.doneAt = ymdhm(new Date(nowMs));
    st.tasks.completed.push(task);
  }
  if (opt.settings) st.settings = opt.settings;
  if (opt.reminderLog) st.reminderLog = opt.reminderLog;
  /* 画布节点种子：opt.flow / opt.dailyFlow = { nodes:[…], edges:[…], scale } */
  if (opt.flow) st.flow = seedFlow(opt.flow);
  if (opt.dailyFlow) st.dailyFlow = seedFlow(opt.dailyFlow);
  return st;
}

function seedFlow(f) {
  const c = JSON.parse(JSON.stringify(f));
  c.nodes = Array.isArray(c.nodes) ? c.nodes : [];
  c.edges = Array.isArray(c.edges) ? c.edges : [];
  c.scale = typeof c.scale === 'number' ? c.scale : 1;
  return c;
}

function seedInit(arg) {
  try {
    /* 只在首次加载时播种：reload 后要保留应用自己写的数据 */
    if (localStorage.getItem('__e2e_seeded') === '1') return;
    localStorage.setItem('onionPlan.state.v2.test', JSON.stringify(arg.test));
    if (arg.prod) localStorage.setItem('onionPlan.state.v2', JSON.stringify(arg.prod));
    else localStorage.removeItem('onionPlan.state.v2');
    sessionStorage.clear();
    localStorage.setItem('__e2e_seeded', '1');
  } catch (e) { /* file:// 下个别环境禁止，忽略 */ }
}

/* ── 打开页面 ── */
async function launch() {
  const { chromium } = resolvePlaywright();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  return browser;
}

async function open(browser, opt = {}) {
  const nowMs = Date.now();
  const testState = buildState({ ...opt, nowMs });
  const prodState = opt.prodTasks ? buildState({ tasks: opt.prodTasks, nowMs }) : null;
  const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(seedInit, { test: testState, prod: prodState });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e && e.message || e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  await page.goto(opt.url || TEST_URL, { waitUntil: 'load' });
  await page.waitForSelector('#statsBar .stat', { timeout: 8000 });
  await page.waitForTimeout(120);
  return {
    page, ctx, errors, nowMs,
    close: () => ctx.close(),
    state: (which = 'test') => readState(page, which),
    /* 应用保存是 300ms 防抖，读写 localStorage 前必须等它落盘 */
    async waitState(pred, msg, timeout = 4000) {
      const started = Date.now();
      let last = null;
      while (Date.now() - started < timeout) {
        last = await readState(page, 'test');
        if (last && pred(last)) return last;
        await page.waitForTimeout(80);
      }
      throw new Error((msg || '状态未在超时内更新') + '\n最后一次读到：' +
        JSON.stringify(last && last.tasks || last).slice(0, 400));
    },
    stats: () => readStats(page),
    card: id => page.locator(`.task[data-id="${id}"]`),
    moduleOf: list => page.locator(`.module[data-list="${list}"]`),
    async clickOp(id, act) {
      const card = page.locator(`.task[data-id="${id}"]`);
      await card.hover();
      await card.locator(`[data-act="${act}"]`).click();
    },
    async confirmDialog(accept = true) {
      await page.waitForSelector('#modalRoot .overlay', { timeout: 4000 });
      if (accept) await page.locator('#modalRoot [data-ok]').click();
      else await page.locator('#modalRoot [data-close]').first().click();
      await page.waitForTimeout(60);
    },
    async closeModal() {
      const btn = page.locator('#modalRoot [data-close]').first();
      if (await btn.count()) { await btn.click(); await page.waitForTimeout(60); }
    }
  };
}

async function readState(page, which = 'test') {
  return page.evaluate(k => {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : null;
  }, which === 'prod' ? KEY_PROD : KEY_TEST);
}

async function readStats(page) {
  return page.evaluate(() => {
    const out = {};
    document.querySelectorAll('#statsBar .stat').forEach(b => {
      const n = b.querySelector('b');
      out[b.dataset.filter] = n ? Number(n.textContent) : NaN;
    });
    return out;
  });
}

module.exports = {
  launch, open, resolvePlaywright, readState, readStats, buildState,
  TEST_DIR, PROJECT_ROOT, TEST_APP, PROD_APP, TEST_URL, PROD_URL, KEY_TEST, KEY_PROD,
  ymd, hm, ymdhm, dayOffset, dateTimeAfter, pad
};