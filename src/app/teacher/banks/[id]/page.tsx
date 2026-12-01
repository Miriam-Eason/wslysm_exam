import Link from "next/link";
import { notFound } from "next/navigation";
import { Prisma } from "@prisma/client";
import { ChevronLeft, ChevronRight, ArrowLeft, BookOpen } from "lucide-react";
import { requireRole } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { QuestionList } from "@/components/teacher/banks/question-list";
import type { EditableQuestion } from "@/components/teacher/banks/question-form-dialog";
import { QUESTION_TYPES, DIFFICULTIES, type QType, type Diff, type QuestionOption } from "@/lib/question";
import { compareUnitValues, normalizeChapterName } from "@/lib/course-chapters";
import { canReadBank, getTeacherContext, subjectColorForName } from "@/lib/teacher-access";
import { Badge } from "@/components/ui/badge";

const PAGE_SIZE = 20;

export default async function BankDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: string;
    type?: string;
    difficulty?: string;
    unit?: string;
    knowledgePoint?: string;
    page?: string;
  }>;
}) {
  const session = await requireRole("teacher");
  const teacher = await getTeacherContext(Number(session.user.id));
  if (!teacher) notFound();

  const { id } = await params;
  const bankId = Number(id);
  if (!Number.isInteger(bankId) || bankId <= 0) notFound();

  const bank = await prisma.questionBank.findUnique({
    where: { id: bankId },
    include: {
      teacher: { select: { name: true } },
      subjectRef: { select: { name: true, color: true } },
    },
  });
  if (!bank || !canReadBank(teacher, bank)) notFound();

  const isOwner = bank.createdBy === teacher.id;

  const sp = await searchParams;
  const filterQuery = (sp.q ?? "").trim();
  const filterType = (QUESTION_TYPES as readonly string[]).includes(sp.type ?? "")
    ? (sp.type as QType)
    : "";
  const filterDifficulty = (DIFFICULTIES as readonly string[]).includes(sp.difficulty ?? "")
    ? (sp.difficulty as Diff)
    : "";
  const filterUnit = sp.unit ?? "";
  const filterKp = sp.knowledgePoint ?? "";
  const page = Math.max(1, Number(sp.page) || 1);

  const andClauses: Prisma.QuestionWhereInput[] = [];
  if (filterQuery) {
    for (const term of filterQuery.split(/\s+/).filter(Boolean)) {
      andClauses.push({
        OR: [
          { stem: { contains: term } },
          { unit: { contains: term } },
          { knowledgePoint: { contains: term } },
        ],
      });
    }
  }
  if (filterUnit === "__EMPTY__") {
    andClauses.push({ OR: [{ unit: null }, { unit: "" }] });
  } else if (filterUnit) {
    andClauses.push({ unit: filterUnit });
  }
  if (filterKp === "__EMPTY__") {
    andClauses.push({ OR: [{ knowledgePoint: null }, { knowledgePoint: "" }] });
  } else if (filterKp) {
    andClauses.push({ knowledgePoint: filterKp });
  }

  const where: Prisma.QuestionWhereInput = {
    bankId,
    ...(filterType ? { type: filterType } : {}),
    ...(filterDifficulty ? { difficulty: filterDifficulty } : {}),
    ...(andClauses.length > 0 ? { AND: andClauses } : {}),
  };

  const [total, allBankTotal, rows, unitRows, kpRows, savedRecord, courseChapters] = await Promise.all([
    prisma.question.count({ where }),
    prisma.question.count({ where: { bankId } }),
    prisma.question.findMany({
      where,
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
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
        knowledgePoint: true,
      },
    }),
    prisma.question.groupBy({ by: ["unit"], where: { bankId }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["knowledgePoint"], where: { bankId }, _count: { _all: true } }),
    isOwner
      ? Promise.resolve(null)
      : prisma.teacherSavedBank.findUnique({
          where: { teacherId_bankId: { teacherId: teacher.id, bankId } },
        }),
    bank.subjectId !== null
      ? prisma.courseChapter.findMany({
          where: { subjectId: bank.subjectId },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { id: true, name: true, sortOrder: true },
        })
      : Promise.resolve([]),
  ]);

  const chapterOrderMap = new Map<string, number>();
  courseChapters.forEach((ch, idx) => {
    chapterOrderMap.set(ch.name, idx);
  });

  const toBuckets = (
    list: { val: string | null; count: number }[],
    unitOrderMap?: Map<string, number>,
  ) => {
    const map = new Map<string, number>();
    for (const r of list) {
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

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const questions: EditableQuestion[] = rows.map((q) => ({
    id: q.id,
    type: q.type as QType,
    stem: q.stem,
    options: (q.options as unknown as QuestionOption[] | null) ?? null,
    answer: q.answer,
    difficulty: q.difficulty as Diff,
    analysis: q.analysis,
    textbook: q.textbook,
    unit: q.unit,
    knowledgePoint: q.knowledgePoint,
  }));

  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    if (filterQuery) q.set("q", filterQuery);
    if (filterType) q.set("type", filterType);
    if (filterDifficulty) q.set("difficulty", filterDifficulty);
    if (filterUnit) q.set("unit", filterUnit);
    if (filterKp) q.set("knowledgePoint", filterKp);
    q.set("page", String(p));
    return `/teacher/banks/${bankId}?${q.toString()}`;
  };

  const subjectName = bank.subjectRef?.name ?? bank.subject ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/teacher/banks"
          className="inline-flex w-fit items-center gap-1 text-sm text-on-surface-variant hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          返回题库列表
        </Link>
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">{bank.name}</h1>
            <Badge variant={bank.visibility === "DEPARTMENT" ? "primary" : "neutral"}>
              {bank.visibility === "DEPARTMENT" ? "系部共享" : "私有"}
            </Badge>
            {bank.allowSelfPractice && <Badge variant="success">自主刷题已开放</Badge>}
            {!isOwner && <Badge variant="primary">来自 {bank.teacher.name}（只读）</Badge>}
          </div>
          <p className="flex items-center gap-1.5 text-sm text-on-surface-variant">
            <BookOpen className="size-4" />
            共 {allBankTotal} 道题（当前匹配 {total} 道）
            {subjectName ? ` · ${subjectName}` : ""}
          </p>
        </div>
      </div>

      <QuestionList
        bankId={bankId}
        isOwner={isOwner}
        initialSaved={Boolean(savedRecord)}
        ownerName={bank.teacher.name}
        bankSubjectId={bank.subjectId}
        bankSubjectName={subjectName}
        bankSubjectColor={
          bank.subjectRef?.color ?? (subjectName ? subjectColorForName(subjectName) : null)
        }
        courseChapters={courseChapters.map((ch) => ({ id: ch.id, name: ch.name }))}
        questions={questions}
        units={toBuckets(
          unitRows.map((r) => ({ val: r.unit, count: r._count._all })),
          chapterOrderMap,
        )}
        knowledgePoints={toBuckets(
          kpRows.map((r) => ({ val: r.knowledgePoint, count: r._count._all })),
        )}
        filterQuery={filterQuery}
        filterType={filterType}
        filterDifficulty={filterDifficulty}
        filterUnit={filterUnit}
        filterKnowledgePoint={filterKp}
      />

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-on-surface-variant">
            第 {page} / {totalPages} 页 · 共 {total} 题
          </span>
          <div className="flex items-center gap-2">
            <PagerLink href={pageHref(page - 1)} disabled={page <= 1} label="上一页" dir="prev" />
            <PagerLink
              href={pageHref(page + 1)}
              disabled={page >= totalPages}
              label="下一页"
              dir="next"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function PagerLink({
  href,
  disabled,
  label,
  dir,
}: {
  href: string;
  disabled: boolean;
  label: string;
  dir: "prev" | "next";
}) {
  const cls = "inline-flex h-9 items-center gap-1 rounded-lg border border-outline-variant px-3 text-sm transition";
  if (disabled) {
    return (
      <span className={`${cls} cursor-not-allowed text-on-surface-variant/40`}>
        {dir === "prev" && <ChevronLeft className="size-4" />}
        {label}
        {dir === "next" && <ChevronRight className="size-4" />}
      </span>
    );
  }
  return (
    <Link href={href} className={`${cls} text-on-surface hover:bg-surface-container-low`}>
      {dir === "prev" && <ChevronLeft className="size-4" />}
      {label}
      {dir === "next" && <ChevronRight className="size-4" />}
    </Link>
  );
}
