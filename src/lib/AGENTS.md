# 公共业务能力

上级规则：[根 AGENTS.md](../../AGENTS.md)。数据契约查 [数据模型总表](../../document/数据模型总表.md)，业务流程查 [开发PRD文档](../../document/开发PRD文档.md)。

## 任务入口

| 任务 | 入口与职责 |
| --- | --- |
| 数据库与鉴权 | [prisma.ts](prisma.ts) 为 App 单例；[password.ts](password.ts) 封装 `@node-rs/bcrypt` 异步多线程密码哈希与校验（兼容 `$2a$/$2b$`）；[auth-guard.ts](auth-guard.ts) 提供页面/API 双身份与实时查库鉴权；[class-access.ts](class-access.ts)、[teacher-access.ts](teacher-access.ts)、[resource-shares.ts](resource-shares.ts) 与 [teacher-resources.ts](teacher-resources.ts) 判断班级、题库、试卷共享权限（系部群组 + 个人管理者/使用者）及科目归属；[department-transfer.ts](department-transfer.ts) 统一教师转系与资源随迁事务（保留个人协作关系，仅清理失权收藏） |
| 学生端聚合 | [student-practice.ts](student-practice.ts) 聚合学生可见考试（含已截止已交卷状态）与开放自主刷题题库（`Enrollment -> Class -> ClassTeacher -> own ∪ saved`） |
| 输入与题目写入 | [validations](validations) 校验输入（含系部、科目、章节、试卷、题库/考试更新与批转系）；[question-data.ts](question-data.ts) 构造题目写入数据；[question-hash.ts](question-hash.ts) 计算去重哈希；[course-chapters.ts](course-chapters.ts) 维护课程章节归一化、自然排序（阿拉伯/中文数字）、自动建章及跨科目/合并同步 |
| 判分、统计与监控 | [grading.ts](grading.ts) 的 `gradeQuestion`；[exam-lifecycle.ts](exam-lifecycle.ts) 统一考试截止判定（60s 自动交卷宽限）、批量错题判分事务 `gradeAndSubmitAttemptInTx` 及独立事务并发收卷 `collectInProgressAttempts`；[exam-shuffle.ts](exam-shuffle.ts) 提供考试题目/选项基于 `attemptId` 的确定性乱序、展示 `A/B/C/D` 重编及与原题规范 `key` 的双向映射；[stats.ts](stats.ts) 提供考试统计（支持按班级筛选）与学生作答明细；[export-stats.ts](export-stats.ts) 生成 `.xlsx` 成绩单；[teacher-monitor.ts](teacher-monitor.ts) 聚合教师授课班级的练习/考试与自主刷题学情（东八区口径）；[teacher-dashboard.ts](teacher-dashboard.ts) 聚合全授课班仪表盘指标、进行中任务进度与各班速览 |
| 跨库与试卷组卷 | [exam-compose.ts](exam-compose.ts)（客户端安全纯函数：`WHOLE`/`QUICK`/`DETAILED`、跨库去重与轮转抽题、`pickReplacementQuestion`）；[compose-server.ts](compose-server.ts)（服务端专用：多题库加载鉴权与去重维度聚合） |
| Excel 导入与模板 | [import](import) 解析、预检；[templates](templates) 生成模板；题目导入复用校验与题目写入能力 |
| 展示与响应 | [question.ts](question.ts) 提供题型与标签；[api.ts](api.ts) 提供统一业务 JSON 响应与分页 |

题目新写入使用 `questionIdentityHash` 的 `v2:` 身份哈希，答案差异通过 `questionAnswerSignature` 比较；两者均可接收数据库 JSON。历史 `contentHash` 仍为旧口径，不能与 v2 直接比较，跨版本查重须读取历史题目计算身份。编辑历史题目保持原哈希；新增及编辑时锁定题库后比较新旧身份。选项内容重复由公共题目校验拒绝。

## 修改要求

- 先复用上述入口；服务端数据库能力与可供客户端使用的纯函数分开，不通过公共导出把 Prisma、鉴权或导入依赖带到客户端。
- 填空正确答案每空包含可接受答案集，学生每空提交一个字符串；判分先归一化，再要求全部空命中。修改时核对题目编辑、导入校验、作答保存与服务端提交链路，不只改 `grading.ts`。
- 组卷筛选中 `null` 表示不限，空字符串表示未标注；抽题按规则顺序排除已选题。更改这些语义时同步核对组卷向导、预览与创建试卷的接口。
- 题目导入的 preview / confirm 共用解析与分析逻辑；修改列、别名或去重口径时同时核对模板、输入校验和写入数据。题目写入、改单元、换科目、转系迁移及科目合并均须通过 [course-chapters.ts](course-chapters.ts) 同步 `CourseChapter` 与 `Question.chapterId`/`unit`。
- 特殊契约或设计原因变化时更新对应说明；不要逐文件复述 imports / exports，不要求统一三段式文件头。
- 判分验证覆盖各题型及填空别名、归一化、缺空和错空；随机选项开启时服务端脱敏重写展示 `key` 为顺序 `A/B/C/D...`，保存与提交必须通过 [exam-shuffle.ts](exam-shuffle.ts) 反向还原为原题规范 `key` 再落库判分（不得更改现有 `seededShuffle` 算法与种子口径）；组卷验证覆盖筛选、库存不足和不重题；导入验证覆盖有效、无效与重复数据。根文件规定的代码检查仍需执行。
