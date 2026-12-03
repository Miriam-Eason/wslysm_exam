// 试卷共享设置（系部群组 + 个人协作者）
import type { NextRequest } from "next/server";
import {
  handleAddShare,
  handleGetShares,
  handleRemoveShare,
  handleUpdateShareRole,
} from "@/lib/resource-shares";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handleGetShares("paper", (await params).id);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handleAddShare(req, "paper", (await params).id);
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handleUpdateShareRole(req, "paper", (await params).id);
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handleRemoveShare(req, "paper", (await params).id);
}
