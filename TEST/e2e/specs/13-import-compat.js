'use strict';
/* 导入兼容：旧备份缺字段不丢任务、缺 list/repeat 按默认值走、类型错误不白屏
   口径：
   - 旧备份 = 只有 version/ui/tasks/flow 的老结构（没有 dailyFlow/settings/reminderLog）
   - 「字段不变」断言任务的键集合与值，不允许凭空长出 repeat/doneCount
   - 「不白屏」= 页面仍有统计条与模块区、正文非空、没有未捕获 pageerror */
const fs = require('fs');
const os = require('os');
const path = require('path');
const app = require('../lib/app');
const { ok, eq, includes, notIncludes } = require('../lib/harness');
const browser = require('../lib/browser');

let seq = 0;
/* 每次导入写一个临时 json；测试结束由 finally 删掉 */
function backupFile(obj) {
  const p = path.join(os.tmpdir(), `e2e-import-${process.pid}-${Date.now()}-${++seq}.json`);
  fs.writeFileSync(p, JSON.stringify(obj, null, 2), 'utf8');
  return p;
}
/* 旧版导出结构：故意不带 dailyFlow / settings / reminderLog */
function oldBackup(tasks) {
  return {
    version: 1,
    ui: { view: 'list' },
    tasks: Object.assign({ monthly: [], weekly: [], daily: [], core: [], urgent: [], completed: [] }, tasks),
    flow: { nodes: [], edges: [], scale: 1 }
  };
}
async function pickFile(t, obj) {
  const file = backupFile(obj);
  await t.page.setInputFiles('#importFile', file);
  return file;
}
async function waitToast(t, needle, timeout = 5000) {
  const started = Date.now();
  let last = '';
  while (Date.now() - started < timeout) {
    const shown = await t.page.evaluate(() => {
      const el = document.querySelector('#toast');
      return !!el && el.classList.contains('show');
    });
    last = (await t.page.locator('#toast').textContent()) || '';
    if (shown && last.includes(needle)) return last;
    await t.page.waitForTimeout(50);
  }
  throw new Error(`提示条未出现「${needle}」；最后一次读到：${JSON.stringify(last)}`);
}
/* 等上一条提示消失，避免把上一步的 toast 当成这一步的结果 */
async function waitToastGone(t, timeout = 5000) {
  await t.page.waitForFunction(
    () => { const el = document.querySelector('#toast'); return !el || !el.classList.contains('show'); },
    null,
    { timeout }
  );
}
/* 确认框出现 → 记住文案 → 点确定 */
async function confirmImport(t) {
  await t.page.waitForSelector('#modalRoot .overlay [data-ok]', { timeout: 5000 });
  const msg = (await t.page.locator('#modalRoot .modal-bd').textContent()) || '';
  await t.page.locator('#modalRoot [data-ok]').click();
  return msg;
}
/* 白屏判据：统计条 4 项、模块区有内容、正文非空、无 pageerror */
async function assertAlive(t, label, expectTasks) {
  const s = await t.page.evaluate(() => ({
    stats: document.querySelectorAll('#statsBar .stat').length,
    modules: document.querySelectorAll('#modules .module').length,
    row: document.querySelectorAll('#modules .modules-row').length,
    text: (document.body.innerText || '').trim(),
    cards: document.querySelectorAll('#modules .task').length
  }));
  eq(s.stats, 4, `${label}：顶部统计条应仍有 4 项`);
  eq(s.row, 1, `${label}：模块区应仍有横向容器`);
  ok(s.modules >= 1, `${label}：模块区为空（白屏），实际模块数 ${s.modules}`);
  ok(s.text.length > 30, `${label}：页面正文为空（白屏）`);
  if (expectTasks != null) eq(s.cards, expectTasks, `${label}：列表区卡片数量`);
  const pe = t.errors.filter(e => e.startsWith('pageerror:'));
  eq(pe.length, 0, `${label}：不应出现未捕获的 JS 错误\n${pe.join('\n')}`);
  return s;
}

module.exports = {
  group: '13 · 导入兼容（旧备份 / 缺字段 / 类型错误）',
  tests: [
    {
      name: '旧备份缺 repeat/doneCount：导入后任务不丢，字段逐项不变',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        let file = null;
        try {
          const backup = oldBackup({
            core: [
              { id: 'old1', title: '旧任务·有截止', note: '旧备注', deadline: '2099-12-31', dlTime: '18:00', createdAt: '2026-11-01 09:30' },
              { id: 'old2', title: '旧任务·无截止', note: '', deadline: '', dlTime: '', createdAt: '2026-11-02 10:00' }
            ]
          });
          file = await pickFile(t, backup);
          const msg = await confirmImport(t);
          includes(msg, '覆盖当前所有数据', '导入前应要求确认覆盖');
          await waitToast(t, '备份导入成功');

          const s = await t.waitState(x => (x.tasks.core || []).length === 2, '旧备份的两条任务应全部导入');
          eq(s.tasks.core.length, 2, '旧备份任务条数');
          eq((s.tasks.completed || []).length, 0, '旧备份里没有已完成任务，不应凭空产生');

          const a = s.tasks.core.find(x => x.id === 'old1');
          ok(!!a, '缺 id=old1 的任务');
          eq(a.title, '旧任务·有截止', '标题不应被改写');
          eq(a.note, '旧备注', '备注不应被改写');
          eq(a.deadline, '2099-12-31', '截止日期不应被改写');
          eq(a.dlTime, '18:00', '截止时刻不应被改写');
          eq(a.createdAt, '2026-11-01 09:30', '创建时间不应被改写');
          /* 字段集合也要一致：老数据没有 repeat/doneCount，导入后不该长出来 */
          eq(Object.keys(a).sort().join(','), 'createdAt,deadline,dlTime,id,note,title', 'old1 的字段集合不应变化');
          ok(!('repeat' in a), '不应凭空添加 repeat 字段');
          ok(!('doneCount' in a), '不应凭空添加 doneCount 字段');
          ok(!('lastDone' in a), '不应凭空添加 lastDone 字段');

          const b = s.tasks.core.find(x => x.id === 'old2');
          ok(!!b, '缺 id=old2 的任务');
          eq(b.deadline, '', '无截止任务仍应无截止');
          eq(Object.keys(b).sort().join(','), 'createdAt,deadline,dlTime,id,note,title', 'old2 的字段集合不应变化');

          /* 卡片上不应出现重复徽标，且页面没有白屏 */
          eq(await t.page.locator('.task[data-id="old1"] .badge.rep').count(), 0, '无 repeat 的任务不应显示重复徽标');
          eq(await t.page.locator('.task[data-id="old1"]').count(), 1, '旧任务应在列表里渲染出来');
          await assertAlive(t, '旧备份导入后', 2);
          /* 补上的默认结构存在，且没有把老字段带坏 */
          ok(Array.isArray(s.dailyFlow && s.dailyFlow.nodes), '缺少 dailyFlow 的旧备份应补成默认结构');
          ok(s.settings && s.settings.remind, '缺少 settings 的旧备份应补成默认设置');
        } finally {
          if (file) { try { fs.rmSync(file, { force: true }); } catch (e) {} }
          await t.close();
        }
      }
    },
    {
      name: '任务缺 list/repeat/createdAt：导入不崩，按默认值渲染且能正常完成归档',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        let file = null;
        try {
          const backup = oldBackup({
            core: [{ id: 'm1', title: '缺 list 与 repeat', deadline: '2099-12-01' }],
            daily: [{ id: 'm2', title: '缺 createdAt 与 note', deadline: '2099-12-02', note: '' }]
          });
          file = await pickFile(t, backup);
          await confirmImport(t);
          await waitToast(t, '备份导入成功');

          const s = await t.waitState(
            x => (x.tasks.core || []).some(y => y.id === 'm1') && (x.tasks.daily || []).some(y => y.id === 'm2'),
            '缺字段的任务应仍被导入'
          );
          eq(s.tasks.core.length, 1, 'core 任务数');
          eq(s.tasks.daily.length, 1, 'daily 任务数');
          eq(await t.page.locator('.task[data-id="m1"]').count(), 1, '缺 list 的任务应能正常渲染');
          eq(await t.page.locator('.task[data-id="m1"] .badge.rep').count(), 0, '缺 repeat 应按「不重复」处理');
          await assertAlive(t, '缺字段导入后', 2);

          /* 缺 list 不影响后续操作：完成 → 归档 → origin 记到原模块 */
          await t.clickOp('m1', 'done');
          const s2 = await t.waitState(
            x => (x.tasks.completed || []).some(y => y.id === 'm1'),
            '缺 list 的任务完成后应能归档'
          );
          const done = s2.tasks.completed.find(y => y.id === 'm1');
          eq(done.origin, 'core', '归档时应记下默认来源模块');
          eq(s2.tasks.core.length, 0, '完成后 core 应为空');
          await assertAlive(t, '缺字段任务完成后', 2);

          /* 「恢复」按 origin 回到默认模块：这条链证明缺 list 也没留下断点 */
          const doneCard = t.page.locator('.task[data-id="m1"]');
          await doneCard.hover();
          await doneCard.locator('.t-op[data-act="restore"]').click();
          const s3 = await t.waitState(x => (x.tasks.core || []).some(y => y.id === 'm1'), '缺 list 的任务应能恢复回原模块');
          eq((s3.tasks.completed || []).length, 0, '恢复后已完成区应为空');
          eq(s3.tasks.core.find(y => y.id === 'm1').list, 'core', '恢复时应按 origin 补上默认 list');
          eq(await t.page.locator('.task[data-id="m1"]').count(), 1, '恢复后任务应回到列表');
          await assertAlive(t, '缺字段任务恢复后', 2);
        } finally {
          if (file) { try { fs.rmSync(file, { force: true }); } catch (e) {} }
          await t.close();
        }
      }
    },
    {
      name: 'deadline 类型错误或 tasks 不是对象：不白屏、给提示、不静默清空数据',
      async fn() {
        const t = await app.open(browser.get(), { tasks: [] });
        const files = [];
        try {
          /* ── A. deadline / dlTime 类型不对：导入不崩，按「无期限」兜底 ── */
          const bad = oldBackup({
            core: [
              { id: 't1', title: '截止是对象', deadline: { y: 2026, m: 12 }, dlTime: null, createdAt: '2026-11-01 08:00' },
              { id: 't2', title: '截止是布尔', deadline: true, dlTime: 930, createdAt: '2026-11-02 08:00' },
              { id: 't3', title: '截止是 8 位数字', deadline: 20261231, dlTime: 2400, createdAt: '2026-11-03 08:00' }
            ]
          });
          files.push(await pickFile(t, bad));
          await confirmImport(t);
          await waitToast(t, '备份导入成功');

          const s = await t.waitState(x => (x.tasks.core || []).length === 3, '类型错误的截止时间不应让导入整体失败');
          for (const id of ['t1', 't2', 't3']) {
            const task = s.tasks.core.find(x => x.id === id);
            ok(!!task, `任务 ${id} 不应丢失`);
            eq(task.deadline, '', `${id}：非法 deadline 应按「无期限」兜底`);
            eq(task.dlTime, '', `${id}：非法 dlTime 应清空`);
          }
          await assertAlive(t, 'deadline 类型错误导入后', 3);

          /* ── B. tasks 是数组（不是对象）：应提示格式错误，保留原数据 ── */
          await waitToastGone(t);
          const arrayShape = {
            version: 1,
            ui: { view: 'list' },
            tasks: [{ id: 'x1', title: '被塞进数组的任务' }],
            flow: { nodes: [], edges: [], scale: 1 }
          };
          files.push(await pickFile(t, arrayShape));
          await waitToast(t, '格式不正确');
          eq(await t.page.locator('#modalRoot .overlay').count(), 0, '格式错误时不应弹出覆盖确认框');
          /* 上面的 3 条数据应原样保留，不能被静默清空 */
          const s2 = await t.state('test');
          eq((s2.tasks.core || []).length, 3, '格式错误的备份不应覆盖现有数据');
          eq(await t.page.locator('.task[data-id="t1"]').count(), 1, '现有任务应仍在页面上');
          await assertAlive(t, 'tasks 不是对象时', 3);

          /* ── C. tasks 为空数组同样是错误结构（当前会被当成空数据导入，等于清库） ── */
          await waitToastGone(t);
          files.push(await pickFile(t, { version: 1, ui: { view: 'list' }, tasks: [], flow: { nodes: [], edges: [], scale: 1 } }));
          await waitToast(t, '格式不正确');
          const s3 = await t.state('test');
          eq((s3.tasks.core || []).length, 3, '空数组 tasks 不应把现有数据清空');
          await assertAlive(t, 'tasks 为空数组时', 3);
        } finally {
          for (const f of files) { try { fs.rmSync(f, { force: true }); } catch (e) {} }
          await t.close();
        }
      }
    }
  ]
};