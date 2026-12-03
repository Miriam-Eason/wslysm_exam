// 跨库联合组卷服务端辅助：鉴权加载多题库、计算统一身份键、聚合去重维度
import { prisma } from "@/lib/prisma";
import { compareUnitValues, normalizeChapterName } from "@/lib/course-chapters";
import { questionIdentityHash } from "@/lib/question-hash";
import {
  canReadRole,
  resolveResourceAccessRole,
  type TeacherContext,
} from "@/lib/teacher-access";
import { dedupeCandidatesAcrossBanks, type CrossBankCandidate } from "@/lib/exam-compose";
import type { Diff, QType } from "@/lib/question";

export type LoadedBankQuestion = CrossBankCandidate & {
  stem: string;
  options: unknown;
  answer: unknown;
  analysis: string | null;
};

export function computeQuestionIdentityKey(q: {
  id: number;
  type: QType;
  stem: string;
  options: unknown;
  contentHash: string;
}): string {
  if (q.contentHash.startsWith("v2:")) {
    return q.contentHash;
  }
  try {
    return questionIdentityHash({ type: q.type, stem: q.stem, options: q.options });
  } catch {
    return `id:${q.id}`;
  }
}

export async function loadReadableBanksQuestions(
  teacher: TeacherContext,
  bankIds: number[],
): Promise<{
  ok: true;
  banks: { id: number; name: string; subjectId: number | null; subject: string | null }[];
  questions: LoadedBankQuestion[];
  unitOrderMap: Map<string, number>;
} | {
  ok: false;
  code: "NOT_FOUND" | "FORBIDDEN";
  message: string;
}> {
  const uniqueIds = [...new Set(bankIds)];
  const banks = await prisma.questionBank.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      name: true,
      subjectId: true,
      subject: true,
      createdBy: true,
      departmentId: true,
      members: {
        where: { teacherId: teacher.id },
        select: { teacherId: true, role: true },
      },
      departmentShares:
        teacher.departmentId !== null
          ? {
              where: { departmentId: teacher.departmentId },
              select: { departmentId: true },
            }
          : false,
    },
  });

  if (banks.length !== uniqueIds.length) {
    return { ok: false, code: "NOT_FOUND", message: "部分题库不存在或已被删除" };
  }

  for (const bank of banks) {
    const role = resolveResourceAccessRole(teacher, {
      createdBy: bank.createdBy,
      departmentId: bank.departmentId,
      members: bank.members,
      departmentShares: Array.isArray(bank.departmentShares) ? bank.departmentShares : [],
    });
    if (!canReadRole(role)) {
      return { ok: false, code: "FORBIDDEN", message: `无权使用题库「${bank.name}」` };
    }
  }

  const bankById = new Map(banks.map((b) => [b.id, b]));
  const subjectIds = [
    ...new Set(banks.map((b) => b.subjectId).filter((id): id is number => id !== null)),
  ];

  const [rows, chapters] = await Promise.all([
    prisma.question.findMany({
      where: { bankId: { in: uniqueIds } },
      orderBy: { id: "asc" },
      select: {
        id: true,
        bankId: true,
        type: true,
        difficulty: true,
        unit: true,
        knowledgePoint: true,
        stem: true,
        options: true,
        answer: true,
        analysis: true,
        contentHash: true,
      },
    }),
    subjectIds.length > 0
      ? prisma.courseChapter.findMany({
          where: { subjectId: { in: subjectIds } },
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { name: true, sortOrder: true },
        })
      : Promise.resolve([]),
  ]);

  const unitOrderMap = new Map<string, number>();
  if (subjectIds.length === 1) {
    chapters.forEach((ch, idx) => {
      if (!unitOrderMap.has(ch.name)) unitOrderMap.set(ch.name, idx);
    });
  } else {
    for (const ch of chapters) {
      const prev = unitOrderMap.get(ch.name);
      if (prev === undefined || ch.sortOrder < prev) {
        unitOrderMap.set(ch.name, ch.sortOrder);
      }
    }
  }

  const questions: LoadedBankQuestion[] = rows.map((r) => ({
    id: r.id,
    bankId: r.bankId,
    bankName: bankById.get(r.bankId)?.name ?? "",
    type: r.type as QType,
    difficulty: r.difficulty as Diff,
    unit: r.unit,
    knowledgePoint: r.knowledgePoint,
    stem: r.stem,
    options: r.options,
    answer: r.answer,
    analysis: r.analysis,
    identityKey: computeQuestionIdentityKey({
      id: r.id,
      type: r.type,
      stem: r.stem,
      options: r.options,
      contentHash: r.contentHash,
    }),
  }));

  return {
    ok: true,
    banks: banks.map((b) => ({
      id: b.id,
      name: b.name,
      subjectId: b.subjectId,
      subject: b.subject,
    })),
    questions,
    unitOrderMap,
  };
}

export function aggregateDeduplicatedDimensions(
  questions: LoadedBankQuestion[],
  bankOrder: number[],
  unitOrderMap?: Map<string, number>,
) {
  const deduped = dedupeCandidatesAcrossBanks(questions, bankOrder);

  const unitCounts = new Map<string, number>();
  const kpCounts = new Map<string, number>();
  const typeCounts: Record<QType, number> = {
    SINGLE_CHOICE: 0,
    MULTIPLE_CHOICE: 0,
    TRUE_FALSE: 0,
    FILL_BLANK: 0,
  };
  const difficultyCounts: Record<Diff, number> = {
    EASY: 0,
    MEDIUM: 0,
    HARD: 0,
  };

  for (const q of deduped) {
    typeCounts[q.type] += 1;
    difficultyCounts[q.difficulty] += 1;
    const unit = (q.unit ?? "").trim();
    unitCounts.set(unit, (unitCounts.get(unit) ?? 0) + 1);
    const kp = (q.knowledgePoint ?? "").trim();
    kpCounts.set(kp, (kpCounts.get(kp) ?? 0) + 1);
  }

  const sortBuckets = (m: Map<string, number>, useUnitOrder: boolean) =>
    [...m.entries()]
      .sort(([a], [b]) => {
        if (useUnitOrder) {
          return compareUnitValues(
            normalizeChapterName(a) ?? "",
            normalizeChapterName(b) ?? "",
            unitOrderMap,
          );
        }
        if (a === "") return 1;
        if (b === "") return -1;
        return a.localeCompare(b, "zh-CN");
      })
      .map(([value, count]) => ({ value, count }));

  return {
    rawTotal: questions.length,
    total: deduped.length,
    duplicateRemoved: questions.length - deduped.length,
    units: sortBuckets(unitCounts, true),
    knowledgePoints: sortBuckets(kpCounts, false),
    types: Object.entries(typeCounts).map(([value, count]) => ({ value: value as QType, count })),
    difficulties: Object.entries(difficultyCounts).map(([value, count]) => ({
      value: value as Diff,
      count,
    })),
  };
}
