import type { ResourceAccessRoleClient, SubjectOption } from "@/components/teacher/banks/types";
import type { SharePreviewMember } from "@/components/teacher/shared/share-helpers";
import type { QType } from "@/lib/question";

export type PaperSummary = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  isPinned: boolean;
  isSaved: boolean;
  origin: "own" | "saved" | "shared";
  accessRole: ResourceAccessRoleClient;
  canWrite: boolean;
  canChangeSubject: boolean;
  ownerId: number;
  ownerName: string;
  ownerDepartmentName: string | null;
  membersPreview: SharePreviewMember[];
  departmentShareNames: string[];
  copiedFromTeacherName: string | null;
  questionCount: number;
  totalScore: number;
  publishedCount: number;
  createdAt: string;
  updatedAt: string;
};

export type PaperPayload = {
  ownPapers: PaperSummary[];
  savedPapers: PaperSummary[];
  sharedPapers: PaperSummary[];
  subjects: SubjectOption[];
};

export type PaperDetailQuestionItem = {
  clientKey: string;
  id?: number;
  questionId?: number;
  sourceId: number | null;
  sourceBankId: number | null;
  sourceBankName: string | null;
  order: number;
  score: number;
  type: QType;
  stem: string;
  analysis: string | null;
};

export type PaperDetailData = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  isOwner: boolean;
  accessRole: ResourceAccessRoleClient;
  canWrite: boolean;
  canChangeSubject: boolean;
  isSaved: boolean;
  ownerName: string;
  ownerDepartmentName: string | null;
  membersPreview: SharePreviewMember[];
  departmentShareNames: string[];
  publishedCount: number;
  blueprintBankIds: number[];
  questions: PaperDetailQuestionItem[];
};

export type PaperBankOption = {
  id: number;
  name: string;
  subject: string | null;
  questionCount: number;
};
