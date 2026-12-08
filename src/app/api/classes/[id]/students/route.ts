// 班内学生列表与手动添加（PRD §11）
import type { NextRequest } from "next/server";
import { hashPassword } from "@/lib/password";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ok, fail, parsePagination } from "@/lib/api";
import { requireApiRole } from "@/lib/auth-guard";
import { loadClassForTeacher } from "@/lib/class-access";
import { DEFAULT_STUDENT_PASSWORD } from "@/lib/constants";
import { addClassStudentSchema } from "@/lib/validations/student";

// GET /api/classes/:id/students?page&pageSize —— 班内学生分页列表
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const { id: idParam } = await params;
  const classId = Number(idParam);
  if (!Number.isInteger(classId) || classId <= 0) {
    return fail("VALIDATION", "无效的班级 ID");
  }

  const cls = await loadClassForTeacher(classId, g.userId);
  if (!cls) return fail("NOT_FOUND", "班级不存在");
  if (!cls.teaches) return fail("FORBIDDEN", "你未授课该班级，请先在「班级列表」中添加");

  const { page, pageSize, skip, take } = parsePagination(req.nextUrl.searchParams);

  // 只统计 / 列出未软删除的学生
  const where = { classId, student: { deletedAt: null } };
  const [total, enrollments] = await Promise.all([
    prisma.enrollment.count({ where }),
    prisma.enrollment.findMany({
      where,
      skip,
      take,
      orderBy: { student: { studentNo: "asc" } },
      select: {
        student: { select: { id: true, studentNo: true, name: true, createdAt: true } },
      },
    }),
  ]);

  return ok({
    items: enrollments.map((e) => e.student),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    class: { id: cls.id, name: cls.name },
  });
}

// POST /api/classes/:id/students —— 授课教师手动添加单个学生入班
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const g = await requireApiRole("teacher");
  if (g.error) return g.error;

  const { id: idParam } = await params;
  const classId = Number(idParam);
  if (!Number.isInteger(classId) || classId <= 0) {
    return fail("VALIDATION", "无效的班级 ID");
  }

  const cls = await loadClassForTeacher(classId, g.userId);
  if (!cls) return fail("NOT_FOUND", "班级不存在");
  if (!cls.teaches) return fail("FORBIDDEN", "你未授课该班级，无法添加学生");

  const body = await req.json().catch(() => null);
  const parsed = addClassStudentSchema.safeParse(body);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "学号或姓名格式有误";
    return fail("VALIDATION", firstMsg, parsed.error.flatten());
  }

  const { studentNo, name } = parsed.data;

  const existing = await prisma.student.findUnique({
    where: { studentNo },
    select: {
      id: true,
      studentNo: true,
      name: true,
      deletedAt: true,
      enrollments: {
        select: {
          classId: true,
          class: { select: { name: true } },
        },
      },
    },
  });

  if (existing) {
    if (existing.deletedAt) {
      return fail("CONFLICT", "该学号已停用（软删除），请联系管理员处理");
    }
    if (existing.enrollments.some((e) => e.classId === classId)) {
      return fail("CONFLICT", "该学生已在本班名单中");
    }
    const other = existing.enrollments.find((e) => e.classId !== classId);
    if (other) {
      return fail("CONFLICT", `该学号已属于「${other.class.name}」，无法重复入班`);
    }
    if (existing.name !== name) {
      return fail(
        "CONFLICT",
        `学号 ${studentNo} 已存在，系统中姓名为「${existing.name}」，请核对后重试`,
      );
    }

    try {
      await prisma.enrollment.create({
        data: { studentId: existing.id, classId },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
        return fail("CONFLICT", "该学生已在本班名单中");
      }
      throw e;
    }

    return ok(
      {
        student: { id: existing.id, studentNo: existing.studentNo, name: existing.name },
        created: false,
      },
      { status: 201 },
    );
  }

  try {
    const passwordHash = await hashPassword(DEFAULT_STUDENT_PASSWORD, 10);
    const created = await prisma.student.create({
      data: {
        studentNo,
        name,
        passwordHash,
        enrollments: { create: { classId } },
      },
      select: { id: true, studentNo: true, name: true },
    });

    return ok({ student: created, created: true }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return fail("CONFLICT", "该学号已存在，请刷新后重试");
    }
    throw e;
  }
}
