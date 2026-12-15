# API 与权限边界

上级规则：[app/AGENTS.md](../AGENTS.md)、[根 AGENTS.md](../../../AGENTS.md)。业务流程与接口定义查 [开发PRD文档](../../../document/开发PRD文档.md)。

## 复用入口

- [auth-guard.ts](../../lib/auth-guard.ts)：`requireApiRole`（实时查库校验教师 `isAdmin`）；[api.ts](../../lib/api.ts)：`ok`、`fail`、`parsePagination`。
- [class-access.ts](../../lib/class-access.ts)：区分班级创建者与授课教师；[teacher-access.ts](../../lib/teacher-access.ts)：统一共享资源权限（`resolveResourceAccessRole`/`getBankAccessRole`/`getPaperAccessRole`/`canReadRole`/`canWriteRole`/`canManageViewers`/`canManageOwnersScope`/`canChangeResourceSubject`）与科目归一；[resource-shares.ts](../../lib/resource-shares.ts)：题库与试卷共享接口公共事务逻辑；[teacher-resources.ts](../../lib/teacher-resources.ts)：列表与组卷可用题库聚合。
- [student-practice.ts](../../lib/student-practice.ts)：学生可见考试聚合与 `Enrollment -> Class -> ClassTeacher -> (own ∪ saved)` 自主刷题题库聚合。
- [validations](../../lib/validations) 提供全部 Zod 输入校验；[export-stats.ts](../../lib/export-stats.ts) 生成 `.xlsx` 成绩单导出。
- 教师端新增核心路由：`/api/subjects`、`/api/subjects/:id/chapters{,/:chapterId,/reorder,/merge}`、`/api/teacher/share-targets`、`/api/banks/:id/{save,pin,copy,shares}`、`/api/compose/{dimensions,preview,replace-one}`、`/api/papers/*`（含 `/:id/shares`）、`/api/exams/:id/{copy,restore,close,reopen,stats/export}`、`/api/teacher/dashboard`、`/api/teacher/monitor`、`/api/teacher/monitor/students/:studentId`；超管端：`/api/admin/{departments,subjects,subjects/merge,teachers/transfer-department,browse}`。
- 学生作答与刷题链路：[科目列表](student/subjects/route.ts) / [科目详情](student/subjects/[subjectId]/exams/route.ts)；考试作答 [开始/续答](student/exams/[id]/attempt/route.ts) → [保存](student/attempts/[id]/save/route.ts) → [提交](student/attempts/[id]/submit/route.ts) → [结果](student/attempts/[id]/result/route.ts)；自主刷题 [章节](student/self-practice/chapters/route.ts) → [拉题](student/self-practice/questions/route.ts) → [判分](student/self-practice/answer/route.ts) / [标记](student/self-practice/flag/route.ts)。
- 题目、组卷、导入及判分能力见 [lib/AGENTS.md](../../lib/AGENTS.md)，不要在新接口中另建一套规则。

## 修改要求

- 受保护业务接口调用 `requireApiRole`，失败立即返回；角色匹配后仍须检查共享可见性、题库/试卷/班级所有者或作答记录的资源归属。不能仅凭请求中的 ID 读写数据。
- 班级权限使用 `loadClassForTeacher` 的 `teaches` / `isCreator`；题库与试卷使用 `getBankAccessRole` / `getPaperAccessRole` 区分归属者（`OWNER`，全部权限含删库/任免管理者/增删系部群组）、管理者（`MANAGER`，可编辑内容并增删个人使用者）、使用者（`VIEWER`，只读/收藏/组卷/复制）与系部群组（`DEPARTMENT`，整组只读/收藏/组卷/复制）；新建及复制题库/试卷默认私有（无共享记录），外系部管理者不可修改资源所属科目；题库所属科目限本系部，标准试卷（新建与归属者编辑）与考试允许复用教师有权访问的跨系部资源所属科目（由 `resolveOrCreateSubject` 开启 `allowAccessibleCrossDepartment` 校验）。
- 课程章节接口（`/api/subjects/:id/chapters/*`）允许超管、同系部教师或关联题库 `MANAGER` 管理；题目写入、批量改单元、导入确认、题库换科目及科目合并均须保持 `CourseChapter` 与 `Question.chapterId`/`unit` 同步。
- 业务 JSON 响应沿用 `ok` / `fail`；请求按对应 Zod schema 校验。Auth.js 回调、健康探针和 `.xlsx` 成绩单/模板下载保留各自协议，不机械包装成业务 JSON 或强加角色登录。
- 作答题目来自 `ExamQuestion` 快照。开始/续答响应不含正确答案和解析；开启 `shuffleOptions` 时 `/attempt` 与 `/result` 下发重排后的顺序 `A/B/C/D` 选项（`/result` 同步还原本次题序与映射后的展示字母），`/save` 与 `/submit` 在服务端按 `attemptId` 反向还原为原题规范 `key` 后再落库判分；保存只写草稿，不接受客户端判分结果；提交在服务端判分；考试一旦存在作答记录后禁止修改 `shuffleQuestions` / `shuffleOptions`。
- 自主刷题 `GET /api/student/self-practice/{chapters,questions}` 统一按课程聚合全部开放题库（不跨库去重、忽略 `bankId`、不向学生暴露题库名称或列表），`questions` 响应严禁包含 `answer`、`analysis` 或 `bankName` 字段；单题答案与解析仅在学生提交 `POST /api/student/self-practice/answer` 由服务端判分后随该次响应返回，且只更新 `StudentQuestionProgress`，不混入 `WrongQuestion`。
- 结果接口校验作答归属及 `SUBMITTED` 状态后才返回正确答案与解析；已过期且已交卷的考试仍保留成绩与结果查询权限，已截止未交卷不允许新开/续答。
- 响应字段按业务阶段明确选择，不把含答案、密码哈希等内部字段的 Prisma 记录直接返回。
- 修改后检查正确角色、未登录、错误角色与其他用户资源访问；涉及作答或自主刷题时覆盖答案披露边界。
