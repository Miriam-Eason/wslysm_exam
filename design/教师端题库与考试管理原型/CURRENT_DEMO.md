# 当前 Demo 清单与 Stage 1 说明

本目录包含“智慧题库与考务系统”的纯静态交互原型（Stage 1 三端 UI/UX 原型完备化成果），对应架构蓝图见 [系统优化与架构重构方案](../../document/系统优化与架构重构方案.md) 第一部分，学生端视觉规范见 [学生端风格design](../学生端风格design.md)。

所有页面完全离线运行于纯 HTML / CSS / JavaScript + 本地 SVG 图标，不依赖任何 CDN 与生产数据库。

## 快速启动

```bash
npm run demo
```

启动后默认访问 `http://127.0.0.1:4173/index.html`（三端原型总览门户）。也可直接双击打开 [index.html](index.html) 通过 `file://` 离线预览（注：个别跨页跳转参数如 `?id=` 在所有浏览器本地均可用）。

## 三端页面矩阵

### 总览入口

- [index.html](index.html)：三端统一入口页（进入教师工作台、超管控制台、学生移动端，附带“重置全部演示数据”与早期对比存档入口），延续原 Demo 的极简卡片风格。

### 跨端状态总线（全流程串联）

所有教师端、超管端与学生端页面共享同一个状态层 [assets/app-store.js](assets/app-store.js)（`localStorage` 持久化 + `window.name` 兜底 + 损坏状态自动重建），并在侧栏底部及学生端顶栏提供“切换视角”，无需回到入口页即可顺畅体验跨端联调闭环：

1. **教师端建库/导题 → 试卷编排 → 发布考试 → 学生作答 → 教师端查看统计**：在 [exam-create.html](exam-create.html) 发布面向 `24普5` 的考试/练习后，切换学生视角会在 [student-home.html](student-home.html) 即时出现；学生林雨桐在 [student-exam.html](student-exam.html) 提交后，分数、耗时与逐题选择自动回流至 [exam-stats.html](exam-stats.html) 与错题本。
2. **超管合并科目 → 教师与学生同步刷新**：在 [admin-departments.html](admin-departments.html) 合并同义科目后，题库、试卷、考试及学生端按科目列表同步归并。
3. **强制清缓存**：所有静态 CSS / JS 引用均附带版本号 `?v=20261118-5`，避免 `npm run demo` 本地静态服务的浏览器旧缓存导致空白或旧数据问题。

### 教师端（5 大一级导航模块）

| 模块 | 页面 | 说明与核心交互 |
| --- | --- | --- |
| 仪表盘 | [teacher-dashboard.html](teacher-dashboard.html) | 动态统计 KPI 汇总、多科目进行中/已截止考试与练习动态 |
| 班级管理 | [teacher-classes.html](teacher-classes.html) | 创建班级、加入全校共有班级、打开 48 人学生花名册与模拟新生导入、共同授课团队管理 |
| 题库管理 | [dir-2-v2.html](dir-2-v2.html) | “我的 / 系部共享”视图切换、按科目课程筛选、题库可见性开关（`isPublic`）、自主刷题开关（`allowSelfPractice`）、共享题库一键“收藏引用”与“复制到我的” |
| 题库详情 | [bank-detail.html](bank-detail.html) | `id` 参数区分自有/只读共享视图（如 `?id=1001&scope=shared`）；题干搜索、多维筛选、下载 CSV 模板、Excel 4 题预检导入、单题与批量改元数据/删除 |
| 试卷管理 | [paper-management.html](paper-management.html) | 独立“我的试卷 / 系部共享”与置顶筛选、复制试卷、定稿直发考试（跳转 `exam-create.html`） |
| 试卷编排 | [paper-detail.html](paper-detail.html) | 题目顺序调整（上移/下移）、分值编辑、跨题库同题型“换一题”与补题、复制为新试卷 |
| 考试管理 | [exam-management.html](exam-management.html) | 四维筛选（进行中 / 已截止 / 已下架 / 搜索 / 班级 / 科目 / 类型）、发布与截止控制、复制考试弹窗、恢复上架、进入详情与统计 |
| 考试详情 | [exam-detail.html](exam-detail.html) | 动态调整参与班级、修改关联科目与截止时间、复制克隆考试弹窗、已有作答时不可变题目快照锁定（`ExamQuestion`） |
| 新建考试 | [exam-create.html](exam-create.html) | 4 步向导：一键填入示例参数 + 练习可选截止日期 → 双轨组卷（已有试卷 `PAPER` / 跨题库 `BANKS` 手动抽题，单题“换一题”与“顺便存为新试卷”）→ 参与班级 → 确认创建 |
| 考试统计 | [exam-stats.html](exam-stats.html) | 班级切换器、汇总 KPI、客观题展开查看各选项选择人数与选对率、学生名单检索与单生答卷抽屉、导出 BOM CSV 成绩单 |

### 超级管理员端（5 大一级导航模块）

| 模块 | 页面 | 说明与核心交互 |
| --- | --- | --- |
| 控制台 | [admin-dashboard.html](admin-dashboard.html) | 全校资源汇总与系部分布快捷入口 |
| 系部与科目 | [admin-departments.html](admin-departments.html) | 系部 CRUD（存在关联资源时保护禁止直删）、全校科目字典、多选同义科目发起「合并科目」迁移预览 |
| 教师账号 | [admin-teachers.html](admin-teachers.html) | 按系部筛选、新建/编辑角色、勾选批量「划转系部」（支持可选同步迁移名下题库与试卷） |
| 学生账号 | [admin-students.html](admin-students.html) | 42 名多班级在籍样本、按班级/密码状态筛选、分页与批量重置密码、新建与 CSV 批量导入预检弹窗 |
| 全校数据浏览 | [admin-browse.html](admin-browse.html) | 四合一只读审计视图（班级 / 题库 / 试卷 / 考试与练习），支持点击行展开只读详情弹窗 |

### 学生端（移动端 `430px` Serene Study 高保真 UI + 跨端联动）

| 页面 | 说明与核心交互 |
| --- | --- |
| [student-home.html](student-home.html) | 1:1 复刻真实版毛玻璃顶栏与悬浮底部 3 Tab 胶囊栏（`练习`/`错题本`/`我的`）；支持「按科目」与「全部」双视角切换、即将截止提醒直达作答、右上角「切换视角」直达教师/超管端 |
| [student-subject.html](student-subject.html) | 科目内「考试与练习」与「自主刷题训练」分栏；历史超过 5 项自动折叠防平铺；自主刷题使用复用自定义下拉组件筛选科目/范围/题库并展示按章节进度卡片，刷题会话内支持章节下拉切换与复用 `.q-grid-matrix` 棋盘格选题 |
| [student-exam.html](student-exam.html) | 1:1 还原 `ExamClient` 在线作答页：4 题型内嵌填空、实时倒计时、进度条、标旗、底部答题卡跳题弹窗、确认交卷后自动判分并同时写入错题本与教师端统计 |
| [student-result.html](student-result.html) | 1:1 还原 `ResultPage` 作答结果页：动画 SVG 得分圆环、正确/错误/用时统计、再次作答按钮与可折叠逐题红绿答案解析 |
| [student-wrong.html](student-wrong.html) | 1:1 还原 `WrongQuestionsPage` 分组卡片 + 科目胶囊与待巩固/已掌握过滤，点击进入错题详情双模式页 |
| [student-wrong-detail.html](student-wrong-detail.html) | 1:1 还原 `WrongDetailPage`：分段切换「记忆模式」（对照答案解析）与「重做模式」（一题一屏重练并自动标记已掌握） |
| [student-me.html](student-me.html) | 1:1 还原 `StudentMePage`：渐变头像名片、动态练测/错题数统计、默认密码提醒、交互式修改密码弹窗与恢复初始演示数据 |

## 共享脚本与样式

- 统一状态与数据层：[assets/demo-data.js](assets/demo-data.js)、[assets/exam-data.js](assets/exam-data.js)、[assets/app-store.js](assets/app-store.js)
- 壳层与通用组件：[assets/shell.js](assets/shell.js)、[assets/base.css](assets/base.css)、[assets/stage1-shared.css](assets/stage1-shared.css)
- 各业务模块脚本与样式：[assets/b2.css](assets/b2.css)、[assets/b2.js](assets/b2.js)、[assets/bank-detail.css](assets/bank-detail.css)、[assets/bank-detail.js](assets/bank-detail.js)、[assets/papers.css](assets/papers.css)、[assets/papers.js](assets/papers.js)、[assets/exam.css](assets/exam.css)、[assets/exam.js](assets/exam.js)、[assets/exam-create.css](assets/exam-create.css)、[assets/exam-create.js](assets/exam-create.js)、[assets/exam-stats.css](assets/exam-stats.css)、[assets/exam-stats.js](assets/exam-stats.js)、[assets/student.css](assets/student.css)、[assets/student.js](assets/student.js)

## 历史方向对比稿（保留存档）

早期的方案比较页（[dir-1.html](dir-1.html)、[dir-2-v1.html](dir-2-v1.html)、[dir-2.html](dir-2.html)、[dir-3.html](dir-3.html)、[thumbs.html](thumbs.html)）及其配套参考文档（[spec.md](spec.md)、[directions.md](directions.md)、[direction-approved.md](direction-approved.md)、[sharing-feasibility.md](sharing-feasibility.md)、[exam-data-notes.md](exam-data-notes.md)）均完整保留在当前目录中，不影响新版 Stage 1 原型。

## 浏览器校验记录

已通过 headless Chrome CDP 验证全部 19 个桌面端视图（`1440×900`）与 14 个移动端视图（`393×852`）加载零报错、零水平溢出，并通过科目合并、教师划转系部、班级花名册导入新生、学生批量导入预检、题库批量改维度/导入题目、跨表审计弹窗、双轨组卷换一题，以及学生端 39 项首页切换、在线作答交卷跳结果页与错题重做等 12 项交互断言。
