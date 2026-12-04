'use strict';
/* 极简测试框架：不依赖第三方断言库，输出人可读的 ✓ / ✗ */

const state = { tests: [], current: '' };

function group(name, tests) {
  for (const t of tests) state.tests.push({ ...t, group: name });
}

async function runAll(hooks = {}) {
  const results = [];
  let lastGroup = '';
  for (const t of state.tests) {
    if (t.group !== lastGroup) {
      process.stdout.write(`\n${t.group}\n`);
      lastGroup = t.group;
    }
    const started = Date.now();
    try {
      if (hooks.beforeEach) await hooks.beforeEach(t);
      await t.fn();
      const ms = Date.now() - started;
      results.push({ ...t, ok: true, ms });
      process.stdout.write(`  \x1b[32m✓\x1b[0m ${t.name}  \x1b[90m(${ms}ms)\x1b[0m\n`);
    } catch (e) {
      const ms = Date.now() - started;
      results.push({ ...t, ok: false, ms, error: e });
      process.stdout.write(`  \x1b[31m✗\x1b[0m ${t.name}  \x1b[90m(${ms}ms)\x1b[0m\n`);
      const lines = String(e && e.message || e).split('\n');
      for (const l of lines) process.stdout.write(`      \x1b[31m${l}\x1b[0m\n`);
    }
  }
  return results;
}

/* ── 断言 ── */
function ok(cond, msg) {
  if (!cond) throw new Error(msg || '断言失败');
}
function eq(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg || '值不相等'}：期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
  }
}
function ne(actual, unexpected, msg) {
  if (actual === unexpected) {
    throw new Error(`${msg || '值不应相等'}：不应等于 ${JSON.stringify(unexpected)}`);
  }
}
function near(actual, expected, tol, msg) {
  if (Math.abs(actual - expected) > tol) {
    throw new Error(`${msg || '数值超出容差'}：期望 ${expected}±${tol}，实际 ${actual}`);
  }
}
function includes(haystack, needle, msg) {
  if (!String(haystack).includes(needle)) {
    throw new Error(`${msg || '缺少内容'}：期望包含 ${JSON.stringify(needle)}，实际 ${JSON.stringify(String(haystack).slice(0, 300))}`);
  }
}
function notIncludes(haystack, needle, msg) {
  if (String(haystack).includes(needle)) {
    throw new Error(`${msg || '不应包含'}：实际包含 ${JSON.stringify(needle)}`);
  }
}
function arrayEq(actual, expected, msg) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg || '数组不相等'}：期望 ${b}，实际 ${a}`);
}

function summary(results) {
  const pass = results.filter(r => r.ok).length;
  const fail = results.length - pass;
  process.stdout.write('\n' + '─'.repeat(56) + '\n');
  process.stdout.write(`总计 ${results.length} 项：\x1b[32m通过 ${pass}\x1b[0m`);
  if (fail) process.stdout.write(`，\x1b[31m失败 ${fail}\x1b[0m`);
  process.stdout.write('\n');
  if (fail) {
    process.stdout.write('\n失败清单：\n');
    results.filter(r => !r.ok).forEach(r => {
      process.stdout.write(`  · [${r.group}] ${r.name}\n`);
    });
  }
  return fail === 0;
}

module.exports = { group, runAll, summary, ok, eq, ne, near, includes, notIncludes, arrayEq };