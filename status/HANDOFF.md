# HANDOFF · 个人计划安排工作台 · 2026-12-09

> 给"下一个我"看的交接说明。目标、状态、约束、坑、下一步。
> 决策的**理由全文**在 `DECISIONS.md`，这里只列标题，避免两份文件说法漂移。
> 进度与后续方向在 `STATE.md`，本文不重复维护清单。

---

## 目标（一句话）

做一个**单文件、离线、双击即用**的个人计划安排网页，替代纸质计划表，重点解决"到点被叫醒"和"计划被打乱时三秒把任务挪走"。

定位是个人自用 + 课程作业/简历项目，不做商业发布。

## 当前状态（能跑 / 半成品 / 卡住）

**能跑，基线干净。** 正式版已升到 **v1.9.0**（起步面板 + 外壳铺满 + 空模块裁切修复），2026-12-09 23:12 由 promote 写入、提交 `62196c6` 并推送；测试版 `1.9.0-dev` 与正式版只差 2 行版本标记。功能开发已收尾，下一阶段只做界面优化设计（D-26）。

- 正式版 `index.html`：`BUILD='prod'`，`BUILD_VERSION='1.9.0'`，1.9.0 已发布可用
- 测试版 `TEST\index.html`：`BUILD='test'`，`BUILD_VERSION='1.9.0-dev'`，行数与正式版相同（3,846），只差版本标记
- 回归 14 组 65 项全绿（2026-12-09 23:11 在 v1.9.0-dev 上实测）；`TEST\VERSION.txt` = `1.9.0`
- 发布已完成，下一步是挑下一个视觉点，不是再走发布流程（见文末「下一步」）

## 已完成（列文件或提交，不写过程）

| 产出 | 位置 |
|---|---|
| 产品本体（v1.3 提醒+重排 / v1.4.0 双轨 / v1.4.1 提醒条 / v1.5.0 首屏改版 / v1.6.0 横向看板+画布清理 / v1.7.0 重复任务+任意边缘连线+光标锚定缩放 / v1.7.1 导入校验 / v1.8.0 容量提示 / v1.8.1 换底色 / v1.9.0 起步面板+外壳铺满+空模块裁切） | `index.html` |
| 发布/回滚工具链 | `TEST\promote.cmd`+`.ps1`、`TEST\rollback.cmd`+`.ps1` |
| 版本备份 34 个文件（15 份正式版快照 + 3 份回滚前备份 + 1 份 v1.3 初始版 + 15 份日志） | `TEST\archive\` |
| 累计更新日志（v1.3 → v1.9.0） | `更新日志.md` |
| 测试环境说明 | `TEST\README.md` |
| UI 可用性诊断作业（报告 + 3 张标注图） | `交付物\` |
| 产品调研（问卷报告、结论评估等 8 份） | `project01\` |
| 早期手动数据备份（3 份，10 月） | `backups\` |

## 下一阶段：界面优化设计（2026-12-09 起，D-26）

> 功能开发的待办清单**已整体撤销**，不再有「下一个功能做哪个」这个问题。原 P-06 规则解析随功能阶段结案（D-25 + D-26），不要重做。课程表、任务预计时长、移动端 / PWA / 云同步仍然是「不做」，不要复活。

- **只做界面优化**：视觉、布局、信息层级、交互可发现性、反馈文案；不加新功能模块。
- **起点素材**：`STATE.md`「后续方向」里的起点清单（8 条，原「细节债」转成设计输入），或用户自己提的具体痛点。
- **节奏不变**：一个视觉点 → 三条中文验收 + 改前截图 → 改 `TEST\index.html` → `run.cmd` 65 项全绿 → `promote` → 提交（D-21）。
- **最容易踩的红**：`10-layout-and-orphan.js`（横向并排几何）与 `12-canvas-ports-zoom.js`（端口位置、缩放锚定）；UI 改了这两块，断言要同步改并写明理由。
- **没有"UI 完成"的终态**：可选的是审美与可用性，不追功能覆盖；`交付物\` 里已有一份 UI 可用性诊断（报告 + 3 张标注图）可作参考。

## 关键决策与理由

| 决策 | 一行理由 | 详情 |
|---|---|---|
| 单文件、零依赖、无框架 | 用户没有服务器也没有构建链，双击就能用 | D-01 |
| 数据只存 localStorage，key 固定 `onionPlan.state.v2` | 不引后端；key 不变才能导入旧备份 | D-02 |
| TEST 用独立 key `onionPlan.state.v2.test` | 同浏览器 `file://` 下 localStorage 共享，共 key 会互相污染 | D-03 |
| 正式版只由 `promote.ps1` 写入，永不手改 | 防两处代码漂移 | D-04 |
| 提醒以页内为主，`.ics` 降级成补充导出 | Win11 26200 已无系统日历，新版 Outlook 要账号 | D-05 |
| 顺延基准：逾期从今天算、未来从原 DDL 算 | 避免"越逾期越往后顺"的滚雪球 | D-07 |
| 批量操作只产生一步撤销 | `Ctrl+Z` 语义要符合直觉 | D-08 |
| v1.5.0 只改严重度前三条 | 一次改太多无法归因 | D-09 |
| 手机端暂不做 | 用户明确要求 | D-10 |
| 删掉 `temp\` 全套测试脚本 | 用户判定为杂物，且路径已失效 | D-11 |
| v1.6.0 列表任务区横向看板 | 纵向堆成为首屏最大浪费；任务区内部仍纵向，操作习惯不变 | D-16 |
| 删任务时连带删除画布任务点 | 任务点的标题/备注是实时读关联任务的，任务一走就变空白块；用户拍板「一并删除」 | D-17 |
| 重复任务=单条滚动+按周期重置 | 每次到期生成新任务会堆逾期，永远只显示下一次又丢了"到点被叫醒"，折中成周期内保留、跨周期翻篇 | D-18 |
| 画布四向端口 + 光标锚定缩放 | 用户要求连线接任意边缘、缩放以光标为基准；旧实现几何写死、缩放只改 transform 不补滚动 | D-19 |
| 状态文件不记 HEAD，记「代码基线」 | 文件记自己的提交号，提交动作本身就让值过期；代码基线提交前后不变 | D-21 |
| 一次只做一个功能，做完就发 | 攒两个功能一起发，红了分不清谁引起的 | D-21 |
| 否决课程表与预计时长，容量提示只陈述不判断 | 定位是课程作业不推广；"多不多"没有客观标准，误报比不说更糟 | D-22 |
| 导入先做结构校验，坏了就拒绝 | `tasks: []` 以前能通过，确认后等于清库；静默丢数据比报错更糟 | D-23 |
| 容量提示只算「可挪」的一次性任务，一键挪走只跳转 | 口径必须和重排助手一致，否则数字和动作互相打脸；重复任务单独报数 | D-24 |
| 规则解析试做后暂缓，下一个功能改由 P-06 定 | 只填表单的解析说不清解决谁的问题；「可被 e2e 断言」是测试便利，不是用户价值 | D-25 |
| 功能开发收尾，后续只做界面优化 | 待办清单越积越像"欠债"，用户明确不再需要；界面是当前唯一能持续产生可感知收益的方向 | D-26 |
| Agent 只做规则解析，不接模型 | 单文件塞不进模型；云端要 key/要钱/要外发数据；规则可被 e2e 断言 | D-22 |

## 硬约束（技术栈、目录结构、不能动的东西）

**技术栈**：单 HTML 文件，原生 JS + 内联 CSS，无框架、无 npm、无构建步骤、无外部 CDN。新增任何一行代码都保持这个形态。

**目录结构**（`E:\personal_workspace\`）：

```
index.html        ← 正式版，只有 promote 能写
更新日志.md        ← 累计日志，含 <!-- NEW-RELEASES --> 锚点
启动任务计划.bat    ← 双击打开正式版
TEST\             ← 测试版 + 发布/回滚 + archive
backups\          ← 早期数据备份
交付物\ project01\ ← 作业与调研产出
status\           ← 本目录，协作交接文件
```

**绝对不能做**：

1. 手改 `index.html`（正式版）
2. 让正式版和测试版共用 localStorage key
3. 在 `TEST\index.html` 里出现第二处 `const BUILD = 'test';`（promote 会拒绝）
4. 未经确认删文件、覆盖文件、批量改名或移动
5. 动 `E:\project\` 下的其他项目（抖音、天文音效、新工科英语、`project02`、`work*`、`xgkd`，以及 `保研计划_软件工程_2026级.md`、`课程考核标准台账.md`）

**目录可迁移**：所有脚本用 `$PSScriptRoot` / `%~dp0` 推导路径，没有硬编码绝对路径（2026-12-03 从 `E:\project` 迁到 `E:\personal_workspace` 已验证）。

## 文件地图（哪个文件负责什么）

| 文件 | 职责 | 能否手改 |
|---|---|---|
| `index.html` | 正式版全部代码（HTML/CSS/JS 内联，197,163 B / 3,846 行） | ❌ 只能 promote 写 |
| 其中 L1168-1173 | `BUILD` / `BUILD_VERSION` / `STORE_KEY` / `HIST_KEY` 四处常量 | ❌ |
| 其中 L72-80 | `.test-pill` 与 `body.is-test` 的显隐规则 | ❌ |
| 其中 L3816 起 | `init()` 里按 `IS_TEST` 决定标题、页脚、角标绑定 | ❌ |
| `TEST\index.html` | 测试版全部代码，结构同上 | ✅ 主要改这里 |
| `TEST\CHANGELOG.md` | 待发布版本的日志草稿 | ✅ |
| `TEST\VERSION.txt` | 待发布版本号（当前 `1.9.0`） | ✅ |
| `TEST\check.ps1` / `check.cmd` | **基线自检 + 文档对账**（2026-12-06 新增，同日加对账）：正式版未手改 + BUILD 唯一 + 两版差异来源 + `STATE.md` 的「代码基线」是否过期、「最后更新」是否落在未来。只读，退出码 0/1。开工前、发布前跑 | ✅ |
| `TEST\status.ps1` / `status.cmd` | **状态快照**（2026-12-06 新增）：输出可粘贴到 `STATE.md`「硬状态」的 markdown；`-Compact` 是两行摘要（`run.cmd` 尾部自动调用）。记「代码基线」，**不记 HEAD**（见坑 23 / D-21） | ✅ |
| `TEST\sections.ps1` / `sections.cmd` | **分区索引**（2026-12-06 新增）：把 `index.html` 的 23 个 `/* ── 名称 ── */` 锚点导成「行号区间 / 行数」，按 CSS / HTML / JS 切块。用途：e2e 某组红了先定位到区，只看那一区的 diff。只读 | ✅ |
| `TEST\promote.ps1` | 备份正式版 → 复制测试版 → 换 BUILD/版本 → 合并日志 → 校验失败自动恢复 | 谨慎 |
| `TEST\rollback.ps1` | 取 archive 最新 `prod-*.html`，先备份当前正式版再恢复 | 谨慎 |
| `TEST\README.md` | 测试环境使用说明（含 8 步发布流程） | ✅ |
| `TEST\演练记录-2026-11-01.md` | 历史演练记录，正文路径为历史值，**勿改写** | 只读 |
| `TEST\e2e\` | 回归测试：`run.cmd` 双击跑 65 项 / 约 50 秒；`specs\` 按组拆分（`11-repeat.js`、`12-canvas-ports-zoom.js` 是 v1.7.0 新增，`13-import-compat.js` 是 v1.7.1 新增，`14-capacity.js` 是 v1.8.0 新增）；`lib\` 是框架 | ✅ 改行为时同步改断言 |
| `更新日志.md` | 累计日志；只在 `<!-- NEW-RELEASES -->` 下方插入，其余不回改 | 追加 |
| `README.md` | GitHub 仓库门面：是什么、怎么跑、怎么测、已知限制 | ✅ |
| `.gitignore` | 排除 `backups/`（真实数据）、`TEST/archive/`、`交付物/`、`project01/`、`*.ics` | 谨慎：改错会把真实数据推上去 |
| `.gitattributes` | `* -text`，禁止 git 转换换行符（`rollback.ps1` 要求逐字节一致） | 只读 |
| `status\` | 交接文档本目录 | ✅ 由 AI 维护 |

## 已知坑（踩过的、绕开的）

1. **`TEST 测试版` 角标在正式版 DOM 里也存在**。判断角标不能靠搜 DOM 文本，要看 `<body>` 有没有 `is-test` 类。我第一次自检就误报过。
2. **`promote.ps1` 要求 `const BUILD = 'test';` 有且只有一处**，多一处直接拒发。
3. **archive 的 html 和日志分别计 20 份**，所以两类数量可以不相等（2026-12-06 v1.8.0 实测：17 个 html + 13 份日志 = 30）。**`Get-ChildItem -Filter 'prod-*.html'` 数出来的不是快照数**——它把 `prod-before-rollback-*.html`（3 份）和 `prod-v1.3-initial.html`（1 份）一起算了；真正的快照是 `prod-yyyyMMdd-HHmmss.html`（2026-12-06 时 13 份，2026-12-09 已 15 份）。要报数就按这个正则分。早期只有 html 备份，日志备份是后来加的。
4. **同一版本号重复发布会跳过日志合并**，但这条守卫只看草稿第一行标题，而且插入的是 `TEST\CHANGELOG.md` **整个文件**（`promote.ps1` 第 79–90 行）。草稿里积压了已发布的旧版本，旧版本就会被重复合并——2026-12-09 发布 v1.9.0 时 `## v1.8.1` 就多出了一整节（两段逐行相同，已删后一份）。**发布后清空 `TEST\CHANGELOG.md`（只留当版草稿），并顺手按 `^## ` 搜一遍重复标题**。
5. **PowerShell 的 `-like` 在含中文全角标点的长串上会意外返回 false**，而 `IndexOf` 能命中。做文本替换的守卫判断用 `.Contains()`，别用 `-like`。
6. **函数里既 echo 又 return 会把返回值变成数组**，静默污染后续处理。要 echo 用 `Write-Host`。
7. **`.ics` 导入在 Win11 上会弹 Outlook 登录页**，事件根本没导入——这不是权限问题，是系统没日历 App。
8. **`file://` 下部分浏览器限制通知权限**，属浏览器安全策略，不是程序 bug。
9. **删了 `temp\` 之后，`交付物\` 的 docx 和标注图无法重新生成**（生成脚本 `build_ui_report.py`、`annotate_layout.py` 只在回收包 zip 里）。
10. **改完页面要验证 JS 没报错**，用这条（冒烟级，抓不到行为回归）：

```powershell
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
& $edge --headless --disable-gpu --virtual-time-budget=4000 `
  --dump-dom "file:///E:/personal_workspace/TEST/index.html" 2>$null |
  Out-File "$env:TEMP\dom.html" -Encoding utf8
# 然后查 <title>、<body> 的类、页脚版本号
```

11. **应用保存是 300ms 防抖**（`save()` → `setTimeout(flushSave, 300)`）。改完操作立刻读 `localStorage` 会读到旧值，写测试必须用 `waitState` 轮询。
12. **`.cmd` 批处理文件里不要写中文**。文件是 UTF-8，cmd 按 GBK 解析，中文行会被当成命令执行（我踩过：`run.cmd` 报 `'带运行时' is not recognized`）。`.cmd` 里只用 ASCII，中文放 `.md` 和 `.js` 里。
13. **本机到 `github.com:22` 被拒绝**（`Connection refused`），443 可用。已在 `~/.ssh/config` 把 `github.com` 重定向到官方备用入口 `ssh.github.com:443`。**`git remote` 的地址不要改**，保持 `git@github.com:lengbandeng/plan_workbench.git`；想恢复原状就删掉 `~/.ssh/config` 里那一段。
14. **`.gitattributes` 里写了 `* -text`**，禁止 git 转换换行符。原因是 `rollback.ps1` 要求恢复后的正式版与备份**逐字节一致**，一旦 CRLF 被归一化成 LF，`09-publish` 组会假红。别随手删这一行。
15. **列表任务区横向后，卡片变窄会挤压标题**。卡片上的「顺延/编辑/删除」在 `.modules-row` 内是**悬停浮层**（`position:absolute`），靠这条规则 `.modules-row .t-ops{...}` 避免按钮占宽度。改列表卡片样式时别把这条去掉，否则窄卡片里标题会被挤成一两个字一行（v1.6.0 第一版截图就是这个样子）。
16. **画布任务点分两种来源**：关联列表任务（`taskId`，标题/备注/截止实时从任务读，节点自身字段是空的）和独立任务点（`title` 自己存）。所以删除任务时不能先删任务再读快照——那样读到的是空值（v1.5.0 的 bug 就是这样来的）；`deleteTask` 里现在是先计数、确认、再 `removeLinkedNodes(id)`。打开页面还会跑一次 `pruneOrphanNodes`，清掉历史残留的孤儿节点。
17. **重复任务的 `deadline` 不是固定 DDL，而是「当前这次到期」**：`renderAll()` 每次先跑 `syncRepeats()` 自动把翻过去的周期补到当前周期。写测试或排查时别直接读种子 localStorage（读到的是种子里的旧日期），要用 `waitState` 轮询。另外 `advanceRepeatTask(task, now, force)` 的第三参 `force=true` 才是「至少往前推一次」——完成/跳过必须传 true，否则一种情况会踩坑：今天 21:30 到期的每日任务在 10:00 点完成，`ms <= now` 为假、循环一次都不走，完成等于没完成（踩过，第一版就是这样）。
18. **画布连线的 `fromSide`/`toSide` 是 v1.7.0 新增字段**：旧边没有这两个字段时按 `right → left` 兜底，不要写 `e.fromSide || 'right'` 之外的假设。改连线几何（`edgePath` / `canvasAnchor` / `nearestCanvasSide`）时别忘了拖拽预览 `updateGhost` 也用同一套锚点，否则预览和松手后的线对不上。
19. **光标锚定缩放依赖「改 scale → 立刻重设 scrollLeft/Top」**：所以 `.zoom-layer` **不能加 `transform` 过渡**，加了之后滚动补偿按最终比例算，动画期间光标下的内容会飘。Edge 实测 `canvas-wrap.scrollWidth` 已经把 transform 之后的视觉溢出算进滚动区，不需要额外包 sizer；但放大后滚动位置会被 clamp，靠近画布边缘时锚点有 1–2px 误差是正常的。
20. **PowerShell 5.1 里 `$ErrorActionPreference='Stop'` + native 命令写 stderr = 抛 `NativeCommandError` 并终止脚本**，哪怕只是 git 的 CRLF 警告。`check.ps1` / `status.ps1` 的 `Get-Git` 因此会在函数内临时把 EAP 降成 `Continue`。**写新的 git 调用时别照抄 `& git ... 2>$null` 就以为安全**——同样的写法在 sandbox 里已经让脚本整体崩过一次。
21. **「两版差异 N 行」要用按行位置比对，不能用 `Compare-Object` 的条数**：`Compare-Object` 对一行改动记两条（改前 + 改后），干净的基线会数成 4。`check.ps1` / `status.ps1` 里都是逐行 `-cne` 比对得到 2，和文档口径一致。
22. **`.ps1` 必须存成 UTF-8 带 BOM**（`EF BB BF`），`.cmd` 必须纯 ASCII 且无 BOM。编辑器改完 `.ps1` 常把 BOM 丢掉，中文输出就会变乱码；`check.ps1` / `status.ps1` / `sections.ps1` 都是这个规矩。

23. **「把 HEAD 写进文档」是结构性错误，不是手滑**（2026-12-06 两次踩中）。提交动作本身会改变 HEAD，所以任何被提交的文件记自己的提交号，必然「写完就过期」：11:41 记 `977220c` 时它确实是 HEAD，但那次提交产生 `786e571`；11:46 再提交，`7860dfb` 又成了 HEAD。**两次都写对了，两次都立刻错**。改法不是"记得再改一次"，而是换字段：记「代码基线」= `git log -1 -- index.html`（提交文档前后不变）。同理，工作区是否干净、「当前时刻」也不进 `STATE.md`。判据已经进 `check.ps1`，不符会报 `[注意]`。见 D-21。

24. **统计代码区段必须按 `<style>` / `<script>` 切块**。`sections.ps1` 第一版直接取「相邻锚点之间」的范围，把 CSS 的「重复任务设置」算成 466 行（真实 61 行），因为它跨过了 `</style>`（L697）和 `<script>`（L839）——给的是错误的"改动波及面"，比不统计更糟。现在按三块分别切分，未命名区段也会列出来。

25. **`.ps1` 里做中文字符串替换，别用长片段做锚点**。我这次用 `' · 回归测试 ' + $testText ...` 当锚点，实际文件是 `' 个 · 回归测试 '`，差一个字就 0 命中。要么按行号定位后整行替换，要么用 ASCII 片段（如 `· HEAD ' + $headShort`）做锚点，并在替换后断言命中次数。

## 下一步（第一个动作写到能直接执行的程度）

**第一步（每次开工，2 秒）：双击 `TEST\check.cmd`。**

它一次性检查「正式版没被手改 / BUILD 声明唯一 / 两版差几行差在哪」，输出结论 + 退出码（0 正常、1 有问题）。有问题它会直接告诉你怎么撤销。

要手工核对时的等价命令：

```powershell
$w='E:\personal_workspace'
Select-String -Path "$w\index.html","$w\TEST\index.html" -Pattern "const BUILD\s*=|const BUILD_VERSION\s*="
Compare-Object (Get-Content "$w\index.html") (Get-Content "$w\TEST\index.html")
Get-Content "$w\TEST\VERSION.txt"
```

预期：两版差异只有 `BUILD` 与 `BUILD_VERSION` 两行（`VERSION.txt` = `1.9.0`），且「代码基线」不落后于 `git log -1 -- index.html`。不符合就先查原因，别往下改。

**第二步（这轮做什么）：** 功能开发已收尾（D-26），**不要再讨论功能选型**——P-01 / P-05 / 容量提示已结案，规则解析已结案（D-25 / D-26），课程表、任务预计时长、移动端是明确不做的。这一阶段只做**界面优化设计**：等用户给具体优化目标，或从 `STATE.md`「起点清单」里挑一条。

**第三步（动手前）：** 把要改的界面点写成**三条中文验收**（看得见的标准：哪个区域、改成什么、什么算没达到）。UI 改动一般不改数据模型，所以通常**不加**新的 e2e 组；但要先截一张改前图，改完截同角度对比图。开工先改 `TEST\index.html`，流程按 `TEST\README.md` 走。
**一轮只改一个视觉点，改完就发、就提交**（D-21）。一次调字体+间距+颜色三件事，事后分不清哪一项让布局断言变红。

**第四步（每次改完、发布之前，强制）：** 双击 `TEST\e2e\run.cmd`，65 项必须全绿才允许发布。红了先看是哪一组、哪条断言，不要"应该没问题"就硬发。定位顺序：先跑 `TEST\sections.cmd` 看那组对应的区在 `index.html` 的哪几行，只读那一区的 diff，不要全文搜。改了行为导致断言过期，要同步改断言并说明理由。
跑完它会自动打印两行快照（版本/大小/行数/两版差异/archive 数/测试数/HEAD/工作区），**收工更新 `STATE.md` 时直接抄这两行**，不要再手敲数字（手敲已经错过 5 次）。

**第五步（每次收工）：** 先双击 `TEST\status.cmd` 生成 `STATE.md` 的「硬状态」表（贴的时候把「工作区」那一行删掉——它会立刻过期，见坑 23），再提交并推送。

```powershell
cd E:\personal_workspace
git add -A
git status --short        # 必须确认没有 backups/ 交付物/ project01/ TEST/archive/ 混进来
git commit -m "改了什么"
git push
```

> `.gitignore` 会挡住私人数据，但提交前仍然看一眼 `git status`。`backups/` 一旦进了 commit 历史，删文件也删不掉历史，只能重写历史——这是本项目唯一不可逆的操作风险。
>
> 仓库：<https://github.com/lengbandeng/plan_workbench>（公开，`main` 分支）。SSH 走 443，见已知坑 13。