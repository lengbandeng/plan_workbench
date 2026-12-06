# 回归测试（e2e）

改完 `TEST\index.html` 之后，双击 `run.cmd`，几十秒内把核心行为全跑一遍，确认没把别处弄坏。

**它不碰你的真实数据**：Playwright 每次用自己新建的临时浏览器配置目录，和你在 Edge 里日常用的 localStorage 完全隔离。

## 怎么跑

```bat
:: 全量
TEST\e2e\run.cmd

:: 只跑某一组（按编号或关键字过滤）
TEST\e2e\run.cmd --only=06
TEST\e2e\run.cmd --only=顺延
```

输出示例：

```
09 · 发布与回滚脚本（沙箱演练）
  ✓ promote：切换 BUILD、写入版本号、生成两份备份、合并日志  (278ms)
  ...
总计 65 项：通过 65
```

退出码：全绿 `0`，有失败 `1`。可以直接接进别的脚本里。

## 依赖

| 依赖 | 怎么来的 |
|---|---|
| Node | 优先用 PATH 里的 `node`；没有就用 DSH 自带运行时 `%USERPROFILE%\.dsh\dsh-runtimes\…\node.exe`。`run.cmd` 里已经写好这个回退。 |
| Playwright | 本机没有全局 npm 包，`lib/app.js` 会去 npx 缓存（`%USERPROFILE%\.cache\TeleAgent\npm-cache\_npx\*\node_modules\playwright`）里找。 |
| 浏览器 | **不下载内核**，直接驱动系统已装的 Edge（`channel: 'msedge'`）。 |

找不到 Playwright 时会打印尝试过的全部路径，不会静默失败。

## 目录

```
TEST\e2e\
├─ run.cmd              ← 双击这个（找 node 并启动）
├─ run.js               ← 加载 specs、启动浏览器、汇总结果
├─ lib\
│  ├─ app.js            ← 启动 Edge、注入种子数据、读 state、常用交互
│  ├─ browser.js        ← 浏览器单例
│  └─ harness.js        ← 极简断言与报告（不依赖第三方库）
└─ specs\
   ├─ 01-smoke.js       ← 页面能起来、没报错、区块齐全
   ├─ 02-task-crud.js   ← 增 / 改 / 完成 / 恢复 / 删除 / 撤销
   ├─ 03-stats.js       ← 今日到期、逾期、进行中、铃铛、提醒条、清单弹窗
   ├─ 04-progress.js    ← 进度条五档配色、百分比、无期限、已完成
   ├─ 05-modules.js     ← 空模块折叠与展开
   ├─ 06-reorder.js     ← 重排助手、顺延基准、批量撤销
   ├─ 07-reminder-ics.js← 提醒中心、设置持久化、.ics 导出内容
   ├─ 08-isolation.js   ← 测试版/正式版数据 key 隔离
   ├─ 09-publish.js     ← promote/rollback 脚本（在 .sandbox 里演练）
   ├─ 10-layout-and-orphan.js ← 列表横向布局、删除任务后画布任务点清理
   ├─ 11-repeat.js      ← 重复任务（每天 / 每周X / 每月N日 / 自定义）计时与滚动
   ├─ 12-canvas-ports-zoom.js ← 画布四向连线端口、光标锚定缩放
   ├─ 13-import-compat.js ← 旧备份 / 缺字段 / 类型错误的导入兼容
   └─ 14-capacity.js    ← 容量提示口径、一键挪走、数字实时更新
```

## 覆盖了什么（65 项）

| 组 | 项数 | 关键断言 |
|---|---|---|
| 01 冒烟 | 4 | 无 `pageerror`、标题 `[TEST] 计划表`、`body.is-test`、页脚版本、10 个核心元素存在 |
| 02 任务 CRUD | 6 | 新建落到指定模块且字段完整；完成归档并记 `origin`/`doneAt`；恢复回原模块；删除可取消；删除后一次撤销完整还原；编辑不动截止日期 |
| 03 统计口径 | 5 | 今天无时刻算「今日到期」、今天 `00:00` 算「逾期」、昨天算「逾期」、明天/无期限都不算；`active` = 全部未完成；铃铛 = due + overdue；提醒条文案与关闭；清单弹窗条数 |
| 04 进度条 | 5 | `far/d7/d3/d1/over` 五档映射；无期限 0% 灰条；已完成 100% 绿条；百分比公式；逾期标签不出现负号 |
| 05 空模块折叠 | 4 | 有任务时只显示非空模块、折叠条显示「空模块 4 个」；展开后 6 个；空状态全显示且无折叠条；空模块里的按钮带出正确模块 |
| 06 重排 | 6 | 默认只勾「逾期 + 今天」；改到明天不影响未勾选项；**顺延基准**（逾期从今天算、未来从原 DDL 算）；一次撤销全还原；逾期全部移到今天；零勾选时提示且不改数据 |
| 07 提醒 / .ics | 5 | 关注列表条数 = 铃铛；自检信息齐全；设置改动重载后仍生效；提醒中心「完成」直接归档；`.ics` 含 `VCALENDAR`/`VEVENT`/`VALARM`/`TRIGGER:-PT30M`，事件数正确，无期限任务不导出 |
| 08 双轨隔离 | 4 | 测试版看不到正式版数据；写测试版不动正式版 key；两 key 并存互不覆盖；正式版页面标题/类/页脚正确 |
| 09 发布回滚 | 5 | `promote` 换 BUILD、写版本号、生成 2 份备份、合并日志只一次；重复发布跳过合并；BUILD 标记重复时拒发且不动正式版；`rollback` 逐字节还原；无备份时明确报错 |
| 10 布局与画布清理 | 3 | 任务区横向并排且任务区内卡片纵向；删除任务后画布任务点与连线一并删除、无空标题节点；旧数据里的孤儿任务点在打开时被清理 |
| 11 重复任务 | 7 | 每天/每周三/每月15日/自定义每2周周一的日期吸附；完成一次滚到下一次且不归档；过期周期打开时补到当前周期、不堆成多条；「跳过」推后一次；重排助手排除重复任务并提示 |
| 12 画布端口与缩放 | 5 | 未完成节点有上下左右四端口、已完成节点没有；任意边缘连线记录 `fromSide`/`toSide` 且路径锚点落在对应边缘；拖到节点主体按最近边缘接入；滚轮缩放以光标为基准（内容点前后不动）；缩放比例刷新后保持、工具栏以中心缩放 |
| 13 导入兼容 | 3 | 旧备份缺 `repeat`/`doneCount` 时任务不丢、字段集合与值逐项不变；缺 `list`/`repeat`/`createdAt` 能渲染、能完成归档、能恢复回默认模块；`deadline` 类型错误按无期限兜底，`tasks` 不是对象（含空数组）给提示且不清空现有数据 |
| 14 容量提示 | 3 | 今日/逾期只算一次性任务、重复任务单独提示且不进 N/M；一键挪走打开重排助手、默认勾选数 = N+M、点应用前数据不变；完成任务后数字归零、0 值照常显示、无阈值/警告样式 |

## 目前**没**覆盖的（诚实清单）

- **定时提醒真的会不会触发**：`checkReminders` 是 30 秒轮询 + 静音时段 + 去重日志，需要控制时钟才能测，本轮没做。
- **提醒去重日志**的键值与重发逻辑（同上，依赖时间）。
- **重复任务的真实跨零点/跨周/跨月翻转**：`11` 组用「种子数据里放上一个周期的日期」来模拟，没有真的等到零点；跨天翻转依赖 `checkReminders` 的 30 秒轮询 + `renderAll`，逻辑同源但没有时钟注入测试。
- **画布节点增删拖拽、实现路径 6 层嵌套、画布平移**仍未覆盖（本版新增了端口连线与缩放）。
- **JSON 导出、40 份备份历史**（JSON 导入与旧数据兼容已由 `13` 组覆盖）。
- **拖拽换模块**（`dragstart/drop`）。
- **多端 / 手机宽度布局**（用户明确不做移动端专项）。
- **真实系统通知弹窗**（依赖浏览器权限，无法在无头环境验证）。

## 写法：加一条用例

```js
// specs/10-xxx.js
const app = require('../lib/app');
const { eq, ok } = require('../lib/harness');
const browser = require('../lib/browser');

module.exports = {
  group: '10 · 新的一组',
  tests: [
    {
      name: '用例说明写成断言语气',
      async fn() {
        const t = await app.open(browser.get(), {
          tasks: [{ id: 'k1', title: '任务', deadline: app.dayOffset(Date.now(), 2) }]
        });
        try {
          eq((await t.stats()).active, 1, '进行中应为 1');
        } finally { await t.close(); }
      }
    }
  ]
};
```

要点：

- **每个用例自己 `app.open()`**，拿到全新浏览器上下文（localStorage 是干净的），`finally` 里 `close()`。
- **读写 state 必须用 `t.waitState(...)`**：应用保存带 300ms 防抖，直接读 localStorage 会读到旧值。
- 种子数据用 `dayOffset(now, n)` / `dateTimeAfter(now, ms)` 生成相对日期，**不要写死日期**，否则过两天就红。
- 断言失败信息写清"期望什么、实际什么"，报错时能一眼定位。

## 变异测试：确认测试真的会咬人

改动测试本身之后，建议验证它还能抓到 bug。做法是指向一份故意改坏的副本：

```powershell
$src='E:\personal_workspace\TEST\index.html'
$t=[IO.File]::ReadAllText($src,[Text.Encoding]::UTF8)
$bad=Join-Path $env:TEMP 'mutant.html'
# 例：把顺延基准改回"永远从原 DDL 起算"
$t=$t.Replace('const base = (!task.deadline || dl < Date.now()) ? new Date() : new Date(dl);','const base = new Date(dl);')
[IO.File]::WriteAllText($bad,$t,(New-Object Text.UTF8Encoding($false)))
$env:E2E_APP=$bad
TEST\e2e\run.cmd --only=06
$env:E2E_APP=$null
```

`E2E_APP` 环境变量可把测试指向任意 HTML 副本，真实文件不受影响。

已做过的变异验证（2026-12-04）：改坏顺延基准、进度分档边界、空模块折叠开关、`.ics` 闹钟、完成恢复的原模块，**全部被对应 spec 抓到**。

## 已知限制

- 无头 Edge 下系统通知权限不会真的弹窗，相关用例只能验证"文案和状态"，不能验证"真的响了"。
- `09` 组会在 `TEST\e2e\.sandbox\` 下复制整个项目结构跑脚本，每次运行结束自动清理。
- 测试依赖本机时区/日期，跨零点运行理论上可能有时序边缘问题（概率极低，种子数据都是相对当前时间生成的）。