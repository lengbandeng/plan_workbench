# TEST · 测试环境使用说明

这个目录是「个人计划安排工作台」的测试环境。正式版在上级目录的 `index.html`。

## 一句话流程

> **开工前双击 `check.cmd` 自检 → 只改 `TEST/index.html` → 跑 `e2e\run.cmd` 59 项全绿 → 双击 `promote.cmd` 发布 → 出问题双击 `rollback.cmd` 回滚。**

正式版 `E:\personal_workspace\index.html` 不要再手改，它由发布脚本写入。

---

## 一、目录结构

```text
E:\personal_workspace\
├─ index.html                  ← 正式版（发布脚本写入）
├─ 更新日志.md                  ← 正式版累计日志
├─ TEST\
│  ├─ index.html               ← 当前测试版（固定入口）
│  ├─ CHANGELOG.md             ← 待发布版本的更新日志
│  ├─ VERSION.txt              ← 待发布版本号，如 1.7.0
│  ├─ check.cmd / check.ps1    ← 基线自检（开工前跑）
│  ├─ status.cmd / status.ps1  ← 状态快照（收工更新 STATE.md 时跑）
│  ├─ promote.cmd / promote.ps1   ← 一键发布
│  ├─ rollback.cmd / rollback.ps1 ← 一键回滚
│  ├─ README.md                ← 本文件
│  ├─ e2e\                     ← 回归测试（59 项）
│  └─ archive\                 ← 每次发布前的正式版 + 日志备份
└─ backups\                    ← 旧版导出的 JSON 数据备份
```

---

## 二、数据是隔离的

`file://` 页面在同一浏览器里共享 localStorage，所以测试版做了独立 key：

| 版本 | 存储 key |
|---|---|
| 正式版 | `onionPlan.state.v2` |
| 测试版 | `onionPlan.state.v2.test` |

- 在测试版里加任务、改期、点完成，**不会影响正式版**；
- 发布只复制代码，**不复制测试数据**；
- 测试版顶部有橙色「TEST 测试版」角标、页脚显示 `v1.7.0-dev · 测试版`，避免打开错文件；
- 正式版没有角标，页脚显示 `v1.7.0 · 正式版`。

测试版里点顶部「TEST 测试版」角标，会打开「测试工具」：

- **载入正式数据快照**：把正式版任务复制一份到测试环境（只读正式、不写回）；
- **清空测试数据**：把测试环境重置为空，不影响正式版。

---

## 三、日常开发流程

1. **只改 `TEST/index.html`**（以及 `TEST/CHANGELOG.md`、`TEST/VERSION.txt`）。
2. 双击 `TEST/index.html`，确认：
   - 标题是 `[TEST] 计划表`；
   - 顶部有橙色「TEST 测试版」；
   - 页脚是 `vX.Y.Z-dev · 测试版`；
   - 任务数据是测试数据（和正式版不同）。
3. 改完功能后，把本次改动写进 `TEST/CHANGELOG.md`，并把 `TEST/VERSION.txt` 改成新版本号（例如 `1.7.0`），同时把 `TEST/index.html` 里的 `BUILD_VERSION` 改成 `1.7.0-dev`。
4. 测完确认无问题，双击 `TEST/promote.cmd`，输入 `Y`。
5. 打开 `E:\personal_workspace\index.html`，确认：
   - 标题是 `计划表`（没有 `[TEST]`）；
   - 没有橙色角标；
   - 页脚是 `v1.7.0 · 正式版`；
   - 原来的任务数据还在。
6. 如果发布后发现问题：双击 `TEST/rollback.cmd`，输入 `Y`，恢复上一份正式版。

---

## 四、发布脚本做了什么

`promote.ps1`：

1. 检查 `TEST/index.html` 存在，且 `const BUILD = 'test';` 只有一处；
2. 把当前正式版备份到 `TEST/archive/prod-YYYYMMDD-HHMMSS.html`，日志备份为 `更新日志-YYYYMMDD-HHMMSS.md`；
3. 复制测试版到正式版，并把 `const BUILD = 'test';` 改成 `'prod'`；
4. 把 `BUILD_VERSION` 改成 `TEST/VERSION.txt` 里的版本号；
5. 把 `TEST/CHANGELOG.md` 插入根目录 `更新日志.md` 的 `<!-- NEW-RELEASES -->` 标记下面；
6. 只保留最近 20 份正式版备份，旧备份自动清理。

`rollback.ps1`：

1. 找到 `archive` 里最近一份 `prod-*.html`；
2. 先把当前正式版备份为 `prod-before-rollback-*.html`；
3. 恢复该版本和配套日志；
4. 回滚后可以重新发布。

> 发布/回滚只操作代码和日志，**不操作任何任务数据**。

---

## 五、第一次演练清单

| 步骤 | 操作 | 预期 |
|---|---|---|
| 1 | 双击 `TEST/index.html` | 标题 `[TEST] 计划表`，橙色角标，页脚 `v1.7.0-dev · 测试版` |
| 2 | 点橙色角标 → 载入正式数据快照 | 测试环境出现和正式版一样的任务；正式版不变 |
| 3 | 在测试版里改一个任务标题 | 只改到测试环境 |
| 4 | 双击正式版 `index.html` | 没有角标，标题没变，任务标题也没变 |
| 5 | 双击 `TEST/promote.cmd` → 输入 `Y` | 提示已发布 v1.7.0，生成 archive 备份 |
| 6 | 再打开正式版 | 页脚 `v1.7.0 · 正式版`，无角标；任务数据仍是原来的 |
| 7 | 双击 `TEST/rollback.cmd` → 输入 `Y` | 正式版回到发布前 |
| 8 | 再次双击 `promote.cmd` → `Y` | 回到最新正式版，演练结束 |

---

## 六、开工前自检与状态快照（2026-12-06 新增）

两个只读脚本，都不修改任何文件。

| 脚本 | 作用 | 何时用 |
|---|---|---|
| `TEST\check.cmd` | **基线自检**：确认正式版没被手改、测试版就位、版本标记正确。约 2 秒，退出码 0 = 正常 / 1 = 有问题 | **每次开工前**，以及发布前 |
| `TEST\status.cmd` | **状态快照**：输出一段 markdown，可直接粘贴到 `status\STATE.md` 的「硬状态」表（版本、大小、行数、两版差异、archive 分类计数、回归测试组数/项数、HEAD、工作区） | 每次收工更新 `STATE.md` 时 |

`check.cmd` 判定的是三件事：

1. **正式版 `BUILD='prod'`、测试版 `BUILD='test'`，且各只出现 1 处**（`promote.ps1` 要求唯一，多一处直接拒发）。
2. **两版差几行、差在哪**——只差 `BUILD` / `BUILD_VERSION` 两行 = 基线干净；测试版多出来的行 = 未发布改动（正常）。
3. **正式版有没有被手改**：正式版相对上次提交有改动、两版差异又不止版本标记、而且内容不等于 `archive\` 里任何一份快照 → 判为「疑似手改」，退出码 1，并给出撤销命令。
   正常回滚到某份 archive 快照会被识别为「回滚态」并放行（含 v1.3 那种还没有 `BUILD` 常量的老快照）。

> 这条检查是回归测试补不上的：59 项跑的是测试版，即使有人手改了正式版也照样全绿。

`TEST\e2e\run.cmd` 跑完 59 项后会自动追加两行 `status.ps1 -Compact` 输出，所以「跑测试」和「看最新数字」是同一个动作。

---

## 七、自动化回归测试

改完 `TEST\index.html` 之后，**发布前必须跑一遍**：双击 `TEST\e2e\run.cmd`。

- 12 组 59 项，约 40 秒；全绿才算通过（退出码 0 = 通过，1 = 有失败）。
- 只跑某一组：`run.cmd --only=06`（按编号或关键字过滤）。
- 测试用 Playwright 新建的独立浏览器配置，**不会碰你日常 Edge 里的任务数据**。
- 不需要下载浏览器内核，直接驱动系统已装的 Edge。
- 覆盖清单、未覆盖项、加用例的写法：见 `TEST\e2e\README.md`。
- 跑完会自动打印当前版本/大小/差异行数/测试项数，不用再手敲数字。

> 改了功能导致某条断言过期时，要同步改断言并在 `CHANGELOG.md` 里说明原因；**不要为了让测试变绿而删断言**。

---

## 八、注意事项

- **不要直接改正式版**；正式版只由 `promote.ps1` 写入。
- 测试版的 `BUILD` 永远是 `'test'`；发布脚本只改目标文件，不改 `TEST/index.html`。
- `promote.cmd` / `rollback.cmd` 用的是 Windows 自带的 PowerShell，不需要安装额外软件；如果系统禁止脚本执行，`.cmd` 已带 `-ExecutionPolicy Bypass`。
- 备份保留 20 份；如果要做重大改版，建议先把整个 `TEST` 目录复制一份留档。
- 换电脑/清缓存前，仍然建议用正式版的「导出备份」保存任务数据。
- **已知限制**：`.ics` 导出需要目标电脑装有日历 App；Windows 11 已移除自带「日历」，新版 Outlook 又需要 Microsoft 账号，因此在没有日历 App 的电脑上无法完成导入。该限制已写入 v1.5.0 更新日志，**暂不继续投入开发**；后续推广时提醒应优先考虑 PWA / 小程序 / 服务端推送。