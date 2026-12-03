// 超管：全校四合一只读数据浏览（支持详情弹窗预览）
import type { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail, parsePagination } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";

export async function GET(req: NextRequest) {
  const g = await requireApiRole("admin");
  if (g.error) return g.error;

  const sp = req.nextUrl.searchParams;
  const detailType = sp.get("detailType");
  const detailId = Number(sp.get("detailId"));

  if (detailType && Number.isInteger(detailId) && detailId > 0) {
    if (detailType === "classes") {
      const cls = await prisma.class.findUnique({
        where: { id: detailId },
        include: {
          teacher: { select: { name: true, department: { select: { name: true } } } },
          teachers: { include: { teacher: { select: { id: true, name: true, username: true } } } },
          enrollments: {
            where: { student: { deletedAt: null } },
            take: 30,
            include: { student: { select: { id: true, studentNo: true, name: true } } },
          },
          _count: { select: { enrollments: true, examClasses: true } },
        },
      });
      if (!cls) return fail("NOT_FOUND", "班级不存在");
      return ok({
        type: "classes",
        id: cls.id,
        name: cls.name,
        creatorName: cls.teacher.name,
        departmentName: cls.teacher.department?.name ?? null,
        studentCount: cls._count.enrollments,
        examCount: cls._count.examClasses,
        teachers: cls.teachers.map((t) => `${t.teacher.name}（${t.teacher.username}）`),
        sampleStudents: cls.enrollments.map((e) => e.student),
        createdAt: cls.createdAt,
      });
    }

    if (detailType === "banks") {
      const bank = await prisma.questionBank.findUnique({
        where: { id: detailId },
        include: {
          teacher: { select: { name: true } },
          department: { select: { name: true } },
          subjectRef: { select: { name: true } },
          departmentShares: { select: { department: { select: { name: true } } } },
          questions: {
            take: 15,
            orderBy: { id: "asc" },
            select: { id: true, type: true, difficulty: true, unit: true, stem: true },
          },
          _count: { select: { questions: true, savedBy: true, members: true } },
        },
      });
      if (!bank) return fail("NOT_FOUND", "题库不存在");
      return ok({
        type: "banks",
        id: bank.id,
        name: bank.name,
        description: bank.description,
        subjectName: bank.subjectRef?.name ?? bank.subject ?? null,
        departmentName: bank.department?.name ?? null,
        ownerName: bank.teacher.name,
        memberCount: bank._count.members,
        departmentShareNames: bank.departmentShares.map((d) => d.department.name),
        allowSelfPractice: bank.allowSelfPractice,
        questionCount: bank._count.questions,
        savedCount: bank._count.savedBy,
        sampleQuestions: bank.questions,
        createdAt: bank.createdAt,
      });
    }

    if (detailType === "papers") {
      const paper = await prisma.paper.findUnique({
        where: { id: detailId },
        include: {
          teacher: { select: { name: true } },
          department: { select: { name: true } },
          subjectRef: { select: { name: true } },
          departmentShares: { select: { department: { select: { name: true } } } },
          questions: {
            orderBy: { order: "asc" },
            take: 25,
            select: { id: true, order: true, score: true, type: true, stem: true, sourceBankName: true },
          },
          _count: { select: { questions: true, exams: true, savedBy: true, members: true } },
        },
      });
      if (!paper) return fail("NOT_FOUND", "试卷不存在");
      return ok({
        type: "papers",
        id: paper.id,
        name: paper.name,
        description: paper.description,
        subjectName: paper.subjectRef?.name ?? null,
        departmentName: paper.department?.name ?? null,
        ownerName: paper.teacher.name,
        memberCount: paper._count.members,
        departmentShareNames: paper.departmentShares.map((d) => d.department.name),
        questionCount: paper._count.questions,
        examCount: paper._count.exams,
        savedCount: paper._count.savedBy,
        questions: paper.questions,
        createdAt: paper.createdAt,
      });
    }

    if (detailType === "exams") {
      const exam = await prisma.exam.findUnique({
        where: { id: detailId },
        include: {
          teacher: { select: { name: true, department: { select: { name: true } } } },
          subjectRef: { select: { name: true } },
          classes: { include: { class: { select: { id: true, name: true } } } },
          examQuestions: {
            orderBy: { order: "asc" },
            take: 25,
            select: { id: true, order: true, score: true, type: true, stem: true, sourceBankName: true },
          },
          _count: { select: { examQuestions: true, attempts: true } },
        },
      });
      if (!exam) return fail("NOT_FOUND", "考试不存在");
      return ok({
        type: "exams",
        id: exam.id,
        name: exam.name,
        examType: exam.type,
        subjectName: exam.subjectRef?.name ?? null,
        departmentName: exam.teacher.department?.name ?? null,
        ownerName: exam.teacher.name,
        deadline: exam.deadline,
        deletedAt: exam.deletedAt,
        classes: exam.classes.map((c) => c.class.name),
        questionCount: exam._count.examQuestions,
        attemptCount: exam._count.attempts,
        questions: exam.examQuestions,
        createdAt: exam.createdAt,
      });
    }

    return fail("VALIDATION", "不支持的详情类型");
  }

  const tab = sp.get("tab") ?? "classes";
  const q = sp.get("q")?.trim();
  const deptParam = sp.get("departmentId");
  const subjectParam = sp.get("subjectId");
  const departmentId = deptParam ? Number(deptParam) : null;
  const subjectId = subjectParam ? Number(subjectParam) : null;
  const { page, pageSize, skip, take } = parsePagination(sp);

  if (tab === "classes") {
    const where: Prisma.ClassWhereInput = {
      ...(q ? { OR: [{ name: { contains: q } }, { teacher: { name: { contains: q } } }] } : {}),
      ...(departmentId && Number.isInteger(departmentId)
        ? { teacher: { departmentId } }
        : {}),
    };
    const [total, rows] = await Promise.all([
      prisma.class.count({ where }),
      prisma.class.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          teacher: { select: { name: true, department: { select: { name: true } } } },
          _count: { select: { enrollments: true, teachers: true } },
        },
      }),
    ]);
    return ok({
      items: rows.map((c) => ({
        id: c.id,
        name: c.name,
        creatorName: c.teacher.name,
        departmentName: c.teacher.department?.name ?? null,
        studentCount: c._count.enrollments,
        teacherCount: c._count.teachers,
        createdAt: c.createdAt,
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  }

  if (tab === "banks") {
    const where: Prisma.QuestionBankWhereInput = {
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { teacher: { name: { contains: q } } },
              { subjectRef: { name: { contains: q } } },
              { subject: { contains: q } },
            ],
          }
        : {}),
      ...(departmentId && Number.isInteger(departmentId) ? { departmentId } : {}),
      ...(subjectId && Number.isInteger(subjectId) ? { subjectId } : {}),
    };
    const [total, rows] = await Promise.all([
      prisma.questionBank.count({ where }),
      prisma.questionBank.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          teacher: { select: { name: true } },
          department: { select: { name: true } },
          subjectRef: { select: { name: true } },
          departmentShares: { select: { department: { select: { name: true } } } },
          _count: { select: { questions: true, members: true } },
        },
      }),
    ]);
    return ok({
      items: rows.map((b) => ({
        id: b.id,
        name: b.name,
        subjectName: b.subjectRef?.name ?? b.subject ?? null,
        departmentName: b.department?.name ?? null,
        ownerName: b.teacher.name,
        memberCount: b._count.members,
        departmentShareNames: b.departmentShares.map((d) => d.department.name),
        allowSelfPractice: b.allowSelfPractice,
        questionCount: b._count.questions,
        createdAt: b.createdAt,
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  }

  if (tab === "papers") {
    const where: Prisma.PaperWhereInput = {
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { teacher: { name: { contains: q } } },
              { subjectRef: { name: { contains: q } } },
            ],
          }
        : {}),
      ...(departmentId && Number.isInteger(departmentId) ? { departmentId } : {}),
      ...(subjectId && Number.isInteger(subjectId) ? { subjectId } : {}),
    };
    const [total, rows] = await Promise.all([
      prisma.paper.count({ where }),
      prisma.paper.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          teacher: { select: { name: true } },
          department: { select: { name: true } },
          subjectRef: { select: { name: true } },
          departmentShares: { select: { department: { select: { name: true } } } },
          _count: { select: { questions: true, exams: true, members: true } },
        },
      }),
    ]);
    return ok({
      items: rows.map((p) => ({
        id: p.id,
        name: p.name,
        subjectName: p.subjectRef?.name ?? null,
        departmentName: p.department?.name ?? null,
        ownerName: p.teacher.name,
        memberCount: p._count.members,
        departmentShareNames: p.departmentShares.map((d) => d.department.name),
        questionCount: p._count.questions,
        examCount: p._count.exams,
        createdAt: p.createdAt,
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  }

  if (tab === "exams") {
    const where: Prisma.ExamWhereInput = {
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { teacher: { name: { contains: q } } },
              { subjectRef: { name: { contains: q } } },
            ],
          }
        : {}),
      ...(departmentId && Number.isInteger(departmentId)
        ? { teacher: { departmentId } }
        : {}),
      ...(subjectId && Number.isInteger(subjectId) ? { subjectId } : {}),
    };
    const [total, rows] = await Promise.all([
      prisma.exam.count({ where }),
      prisma.exam.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: "desc" },
        include: {
          teacher: { select: { name: true, department: { select: { name: true } } } },
          subjectRef: { select: { name: true } },
          _count: { select: { classes: true, attempts: true } },
        },
      }),
    ]);
    return ok({
      items: rows.map((e) => ({
        id: e.id,
        name: e.name,
        type: e.type,
        subjectName: e.subjectRef?.name ?? null,
        departmentName: e.teacher.department?.name ?? null,
        ownerName: e.teacher.name,
        classCount: e._count.classes,
        attemptCount: e._count.attempts,
        deletedAt: e.deletedAt,
        createdAt: e.createdAt,
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  }

  return fail("VALIDATION", "不支持的浏览标签页");
}
