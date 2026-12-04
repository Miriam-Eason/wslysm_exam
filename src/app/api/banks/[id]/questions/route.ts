// 题目列表（支持题干搜索 + unit/knowledgePoint/type/difficulty 多维筛选 + 同系部只读）/ 新建
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail, parsePagination } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { questionInputSchema } from "@/lib/validations/question";
import { buildQuestionData } from "@/lib/question-data";
import {
  classifyQuestionDuplicate,
  InvalidQuestionIdentityError,
  loadBankQuestionIdentityGroups,
  lockQuestionBank,
  QuestionBankNotFoundError,
} from "@/lib/question-duplicates";
import { QUESTION_TYPES, DIFFICULTIES, type QType, type Diff } from "@/lib/question";
import {
  canReadRole,
  canWriteRole,
  getBankAccessRole,
  getTeacherContext,
} from "@/lib/teacher-access";
import {
  compareUnitValues,
  normalizeChapterName,
  resolveChapterForBank,
} from "@/lib/course-chapters";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const { id } = await params;
  const bankId = Number(id);
  if (!Number.isInteger(bankId) || bankId <= 0) return fail("VALIDATION", "无效的题库 ID");

  const access = await getBankAccessRole(prisma, teacher, bankId);
  if (!access) return fail("NOT_FOUND", "题库不存在");
  if (!canReadRole(access.role)) return fail("FORBIDDEN", "无权查看该题库");

  const bank = await prisma.questionBank.findUnique({
    where: { id: bankId },
    include: {
      teacher: { select: { name: true } },
      subjectRef: { select: { name: true } },
    },
  });
  if (!bank) return fail("NOT_FOUND", "题库不存在");

  const sp = req.nextUrl.searchParams;
  const qParam = sp.get("q")?.trim();
  const typeParam = sp.get("type");
  const diffParam = sp.get("difficulty");
  const unitParam = sp.get("unit");
  const kpParam = sp.get("knowledgePoint");
  const { page, pageSize, skip, take } = parsePagination(sp);

  const andClauses: Prisma.QuestionWhereInput[] = [];
  if (qParam) {
    const terms = qParam.split(/\s+/).filter(Boolean);
    for (const term of terms) {
      andClauses.push({
        OR: [
          { stem: { contains: term } },
          { unit: { contains: term } },
          { knowledgePoint: { contains: term } },
        ],
      });
    }
  }
  if (unitParam === "__EMPTY__") {
    andClauses.push({ OR: [{ unit: null }, { unit: "" }] });
  } else if (unitParam) {
    andClauses.push({ unit: unitParam });
  }
  if (kpParam === "__EMPTY__") {
    andClauses.push({ OR: [{ knowledgePoint: null }, { knowledgePoint: "" }] });
  } else if (kpParam) {
    andClauses.push({ knowledgePoint: kpParam });
  }

  const where: Prisma.QuestionWhereInput = {
    bankId,
    ...(typeParam && (QUESTION_TYPES as readonly string[]).includes(typeParam)
      ? { type: typeParam as QType }
      : {}),
    ...(diffParam && (DIFFICULTIES as readonly string[]).includes(diffParam)
      ? { difficulty: diffParam as Diff }
      : {}),
    ...(andClauses.length > 0 ? { AND: andClauses } : {}),
  };

  const [total, items, unitGroups, kpGroups, savedRecord, subjectChapters] = await Promise.all([
    prisma.question.count({ where }),
    prisma.question.findMany({
      where,
      skip,
      take,
      orderBy: { id: "desc" },
      select: {
        id: true,
        type: true,
        stem: true,
        options: true,
        answer: true,
        difficulty: true,
        analysis: true,
        textbook: true,
        unit: true,
        chapterId: true,
        knowledgePoint: true,
      },
    }),
    prisma.question.groupBy({ by: ["unit"], where: { bankId }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["knowledgePoint"], where: { bankId }, _count: { _all: true } }),
    bank.createdBy === teacher.id
      ? Promise.resolve(null)
      : prisma.teacherSavedBank.findUnique({
          where: { teacherId_bankId: { teacherId: teacher.id, bankId } },
        }),
    bank.subjectId !== null
      ? prisma.courseChapter.findMany({
          where: { subjectId: bank.subjectId },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { name: true },
        })
      : Promise.resolve([]),
  ]);

  const chapterOrderMap = new Map<string, number>();
  subjectChapters.forEach((ch, idx) => {
    chapterOrderMap.set(ch.name, idx);
  });

  const toFacetList = (
    rows: { val: string | null; count: number }[],
    unitOrderMap?: Map<string, number>,
  ) => {
    const map = new Map<string, number>();
    for (const r of rows) {
      const k = (r.val ?? "").trim();
      map.set(k, (map.get(k) ?? 0) + r.count);
    }
    return [...map.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => {
        if (unitOrderMap) {
          const ka = normalizeChapterName(a.value) ?? "";
          const kb = normalizeChapterName(b.value) ?? "";
          return compareUnitValues(ka, kb, unitOrderMap);
        }
        if (a.value === "") return 1;
        if (b.value === "") return -1;
        return a.value.localeCompare(b.value, "zh-CN");
      });
  };

  return ok({
    items,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    units: toFacetList(
      unitGroups.map((r) => ({ val: r.unit, count: r._count._all })),
      chapterOrderMap,
    ),
    knowledgePoints: toFacetList(
      kpGroups.map((r) => ({ val: r.knowledgePoint, count: r._count._all })),
    ),
    bank: {
      id: bank.id,
      name: bank.name,
      subject: bank.subjectRef?.name ?? bank.subject ?? null,
      allowSelfPractice: bank.allowSelfPractice,
      isOwner: bank.createdBy === teacher.id,
      accessRole: access.role,
      canWrite: canWriteRole(access.role),
      isSaved: Boolean(savedRecord),
      ownerName: bank.teacher.name,
    },
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const teacher = await getTeacherContext(g.userId);
  if (!teacher) return fail("UNAUTHORIZED", "教师账号不存在");

  const { id } = await params;
  const bankId = Number(id);
  if (!Number.isInteger(bankId) || bankId <= 0) return fail("VALIDATION", "无效的题库 ID");

  const access = await getBankAccessRole(prisma, teacher, bankId);
  if (!access) return fail("NOT_FOUND", "题库不存在");
  if (!canWriteRole(access.role)) return fail("FORBIDDEN", "无权操作该题库");

  const body = await req.json().catch(() => null);
  const parsed = questionInputSchema.safeParse(body);
  if (!parsed.success) return fail("VALIDATION", "题目校验失败", parsed.error.flatten());

  try {
    const result = await prisma.$transaction(async (tx) => {
      await lockQuestionBank(tx, bankId);
      const currentAccess = await getBankAccessRole(tx, teacher, bankId);
      if (!currentAccess) return { error: "missing" } as const;
      if (!canWriteRole(currentAccess.role)) return { error: "forbidden" } as const;
      const groups = await loadBankQuestionIdentityGroups(tx, bankId);
      const duplicate = classifyQuestionDuplicate(groups, parsed.data);
      if (duplicate) return { error: duplicate } as const;
      const resolvedChapter = await resolveChapterForBank(tx, {
        subjectId: currentAccess.bank.subjectId,
        unitRaw: parsed.data.unit,
        createdBy: g.userId,
      });
      const created = await tx.question.create({
        data: {
          bankId,
          ...buildQuestionData(parsed.data),
          unit: resolvedChapter.unit,
          chapterId: resolvedChapter.chapterId,
        },
        select: { id: true },
      });
      return { id: created.id } as const;
    });
    if ("error" in result) {
      if (result.error === "missing") return fail("NOT_FOUND", "题库不存在");
      if (result.error === "forbidden") return fail("FORBIDDEN", "无权操作该题库");
      return fail("CONFLICT", result.error === "conflict" ? "题库内已存在相同题目，但答案不同" : "题库内已存在相同题目");
    }
    return ok({ id: result.id }, { status: 201 });
  } catch (e) {
    if (e instanceof QuestionBankNotFoundError) return fail("NOT_FOUND", "题库不存在");
    if (e instanceof InvalidQuestionIdentityError) return fail("CONFLICT", `题库中题目 ${e.questionId} 的身份数据无效，无法查重，请先检查该题`);
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("CONFLICT", "题库内已存在相同题目");
    }
    throw e;
  }
}
