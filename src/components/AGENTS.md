# 组件与交互

上级规则：[根 AGENTS.md](../../AGENTS.md)。页面与布局见 [app/AGENTS.md](../app/AGENTS.md)。

## 复用入口

- [arc](arc) 为教师端提供基础组件与动效令牌（搭配各业务目录的 CSS Modules）；[ui](ui) 与 [ResponsiveSidebar](layout/responsive-shell.tsx) 保留给 `/admin`、`/student` 与登录页使用（样式来自 [globals.css](../app/globals.css) 语义 token，类名合并使用 [utils.ts](../lib/utils.ts) 的 `cn`）。
- [motion](motion/index.ts) 为支持动效的区域提供统一的动画运行时与按需挂载底座（`AppMotionProvider`、`m`、`Reorder`、`motionTokens`、`motionPresets`、`useLazyMount`）；目前由 [teacher/layout.tsx](../app/teacher/layout.tsx) 与 [auth-stage.tsx](auth/auth-stage.tsx) 挂载 `AppMotionProvider`，学生作答区保持零动效运行时；若未来 `/student` 或 `/admin` 路由引入 `@/components/motion`，需在其局部布局或边界外层包裹 `AppMotionProvider`。
- [teacher](teacher)、[student](student)、[admin](admin) 放各角色业务组件；[auth](auth) 放登录与退出交互。教师端统一外壳与外观在 [shell](teacher/shell)，路由表在 [routes.ts](teacher/routes.ts)。
- 表单参考 [题目编辑](teacher/bank-detail/question-form-content.tsx)；分步流程参考 [新建考试](teacher/exams/new-exam-workspace.tsx)；题型与标签复用 [question.ts](../lib/question.ts)。
- 教师端统一使用 Arc `ToastStack`（由 [teacher-appearance.tsx](teacher/shell/teacher-appearance.tsx) 挂载）；`/admin` 与 `/student` 继续通过 [providers.tsx](providers.tsx) 与 [ui/sonner.tsx](ui/sonner.tsx) 提供 Sonner Toast。

## 修改要求

- 先查已有组件与变体，保留现有视觉和交互惯例；角色业务规则留在业务组件，不塞入通用 `ui` 组件。
- 客户端组件通过现有 API 协议读写，不导入 Prisma 或服务端鉴权模块；隐藏按钮不能代替服务端权限校验。
- 表单保持数组化答案契约，特别是填空 `answer: string[][]` 与 `chosen: string[]` 的区别；校验规则先查 [validations](../lib/validations)。
- UI 文案遵循根文件的简洁要求；保留必要的错误、状态与无障碍标签，不用额外说明弥补不清楚的布局。
- 保留基础组件的焦点、禁用、键盘及对话框行为；验证本次涉及的成功、失败、提交中状态，学生端同时检查手机宽度。
- 性能与可复用底座约定（新增模块与动画必须遵循）：
  1. 动效统一从 `@/components/motion` 引入 `m`、`Reorder` 与 `motionPresets`（`AppMotionProvider` 以 `<LazyMotion strict>` 异步加载 `domMax`；禁止直接使用全量 `motion.<tag>` 或从 `motion/react` 引入 `Reorder`）。
  2. 非首屏弹窗、抽屉、预览层与重型图表统一使用 `next/dynamic(..., { ssr: false })` 并配合 `useLazyMount(open)` 条件挂载，保证未打开时零首屏 JS 下载并保留关闭退出动画。
  3. 导航与列表 `<Link>` 统一显式传 `prefetch={false}`，避免生产环境视口内批量 `?_rsc=` 预取并发。
  4. 改动打包或新增重型组件后运行 `npm run bundle:report` 与 `node scripts/check-bundle.mjs --strict` 核对分片数量与静态规范。
