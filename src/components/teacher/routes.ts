export const TEACHER_ROUTE_PREFIX = "/teacher";

export const teacherRoutes = {
  dashboard: () => TEACHER_ROUTE_PREFIX,
  banks: () => `${TEACHER_ROUTE_PREFIX}/banks`,
  bankDetail: (id: number | string) => `${TEACHER_ROUTE_PREFIX}/banks/${id}`,
  classes: () => `${TEACHER_ROUTE_PREFIX}/classes`,
  classDetail: (id: number | string) => `${TEACHER_ROUTE_PREFIX}/classes/${id}`,
  papers: () => `${TEACHER_ROUTE_PREFIX}/papers`,
  newPaper: () => `${TEACHER_ROUTE_PREFIX}/papers/new`,
  paperDetail: (id: number | string) => `${TEACHER_ROUTE_PREFIX}/papers/${id}`,
  exams: () => `${TEACHER_ROUTE_PREFIX}/exams`,
  newExam: () => `${TEACHER_ROUTE_PREFIX}/exams/new`,
  publishExam: (paperId: number | string) => `${TEACHER_ROUTE_PREFIX}/exams/new?paperId=${paperId}`,
  examStats: (id: number | string) => `${TEACHER_ROUTE_PREFIX}/exams/${id}/stats`,
  monitor: () => `${TEACHER_ROUTE_PREFIX}/monitor`,
  monitorByClass: (classId: number | string, range?: string) =>
    range
      ? `${TEACHER_ROUTE_PREFIX}/monitor?classId=${classId}&range=${encodeURIComponent(range)}`
      : `${TEACHER_ROUTE_PREFIX}/monitor?classId=${classId}`,
} as const;
