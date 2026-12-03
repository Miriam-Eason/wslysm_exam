export const DEMO_ROUTE_PREFIX = "/ui-demo";

export const demoRoutes = {
  dashboard: () => DEMO_ROUTE_PREFIX,
  banks: () => `${DEMO_ROUTE_PREFIX}/banks`,
  bankDetail: (id: number | string) => `${DEMO_ROUTE_PREFIX}/banks/${id}`,
  classes: () => `${DEMO_ROUTE_PREFIX}/classes`,
  classDetail: (id: number | string) => `${DEMO_ROUTE_PREFIX}/classes/${id}`,
  papers: () => `${DEMO_ROUTE_PREFIX}/papers`,
  newPaper: () => `${DEMO_ROUTE_PREFIX}/papers/new`,
  paperDetail: (id: number | string) => `${DEMO_ROUTE_PREFIX}/papers/${id}`,
  exams: () => `${DEMO_ROUTE_PREFIX}/exams`,
  newExam: () => `${DEMO_ROUTE_PREFIX}/exams/new`,
  publishExam: (paperId: number | string) => `${DEMO_ROUTE_PREFIX}/exams/new?paperId=${paperId}`,
  examStats: (id: number | string) => `${DEMO_ROUTE_PREFIX}/exams/${id}/stats`,
  monitor: () => `${DEMO_ROUTE_PREFIX}/monitor`,
  monitorByClass: (classId: number | string, range?: string) =>
    range
      ? `${DEMO_ROUTE_PREFIX}/monitor?classId=${classId}&range=${encodeURIComponent(range)}`
      : `${DEMO_ROUTE_PREFIX}/monitor?classId=${classId}`,
  // 尚未重构的页面仍指向正式路由，保证无死链
  examDetail: (id: number | string) => `/teacher/exams/${id}`,
} as const;
