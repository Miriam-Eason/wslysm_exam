# 页面与布局

上级规则：[根 AGENTS.md](../../AGENTS.md)。本文件的页面规则用于 `page.tsx`、布局及页面内交互；Route Handler 另读 [api/AGENTS.md](api/AGENTS.md)。

## 入口与边界

| 任务 | 先看 |
| --- | --- |
| 角色路由与登录 | [统一登录入口](page.tsx)（`/` 集成学生/教师切换，`/teacher/login`、`/student/login` 由 `proxy.ts` 重定向至 `/?role=...`）、[管理员登录](superadmin/page.tsx)、[auth.ts](../auth.ts)、[proxy.ts](../proxy.ts) |
| 教师与超管布局 | [teacher/layout.tsx](teacher/layout.tsx)、[TeacherShell](../components/teacher/shell/teacher-shell.tsx)、[admin/layout.tsx](admin/layout.tsx)、[ResponsiveSidebar](../components/layout/responsive-shell.tsx) |
| 超管业务页面 | [控制台](admin/page.tsx)、[系部与科目](admin/departments/page.tsx)、[教师管理](admin/teachers/page.tsx)、[学生管理](admin/students/page.tsx)、[全局数据浏览](admin/browse/page.tsx) |
| 教师端页面 | [工作台](teacher/page.tsx)、[班级](teacher/classes/page.tsx)、[学情监控](teacher/monitor/page.tsx)、[题库](teacher/banks/page.tsx)、[试卷库](teacher/papers/page.tsx)、[考试与统计](teacher/exams/page.tsx) |
| 学生页面与作答 | [student/layout.tsx](student/layout.tsx)、[首页](student/page.tsx)、[科目详情/自主刷题](student/subjects/[subjectId]/page.tsx)、[作答客户端](student/exams/[id]/exam-client.tsx)、[错题本](student/wrong/page.tsx) |

## 修改要求

- 教师与管理员布局调用 `requireRole`；教师/学生统一登录入口为 `/`（`/?role=student`、`/?role=teacher`），管理员登录入口为 `/superadmin`，均不受相应业务布局包裹。`Teacher.isAdmin = true` 允许在 `/teacher` 与 `/admin` 之间双身份切换（`requireRole("admin")` 每次从 DB 实时核验 `isAdmin`；教师/超管严禁切入 `/student`）。修改路由时核对公开登录入口与受保护页面边界。
- 教师端 `/teacher` 采用 Arc UI v2.0 布局（`TeacherAppearanceProvider` + `TeacherShell`：桌面 216px 固定侧栏 + 移动端顶部固定/右下角悬浮操作条，亮色/暗色/跟随系统主题持久化至 `localStorage`，离开 `/teacher` 时清理 `<html>` 主题属性）；`/admin` 继续使用 `ResponsiveSidebar` 外壳（桌面 240px 侧栏，`< 860px` 切换顶部栏 + 抽屉导航）。
- `/teacher/exams/[id]` 已下线；教师端考试入口统一为 `/teacher/exams` 列表与 `/teacher/exams/[id]/stats` 成绩统计页。
- 学生布局只提供外壳，不统一鉴权；移动端 `max-w-[430px]` 内保持「按科目 / 全部」及 3 Tab 导航，且不设跨角色切换按钮。服务端页面读取受保护数据前使用 `requireRole`；客户端页面通过有鉴权的 API 获取数据，不以客户端角色判断代替服务端校验。
- `proxy.ts` 是路由网关，不替代页面数据读取或 API 的角色与资源权限检查；改动登录跳转时核对 `forceSignIn` 失效会话路径。
- 保持 Server/Client 边界；交互状态放在客户端组件，Prisma、服务端鉴权及正确答案不随普通作答页面传给浏览器。Next.js 具体 API 先查根规则指定的本地指南。
- 页面内也有完整交互代码。调整 UI 时复用 `src/components/ui` 与全局样式，遵循根文件的简洁表达要求；不要只检查 components 目录。
- 改动后验证受影响角色的登录、直接访问、无权访问及业务流程；学生 UI 同时检查手机宽度下的作答与导航。
