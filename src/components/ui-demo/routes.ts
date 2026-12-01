export const DEMO_ROUTE_PREFIX = "/ui-demo";

export const demoRoutes = {
  banks: () => `${DEMO_ROUTE_PREFIX}/banks`,
  bankDetail: (id: number | string) => `${DEMO_ROUTE_PREFIX}/banks/${id}`,
  papers: () => `${DEMO_ROUTE_PREFIX}/papers`,
  newPaper: () => `${DEMO_ROUTE_PREFIX}/papers/new`,
  // 尚未重构的页面仍指向正式路由，保证无死链
  paperDetail: (id: number | string) => `/teacher/papers/${id}`,
  publishExam: (paperId: number | string) => `/teacher/exams/new?paperId=${paperId}`,
} as const;
