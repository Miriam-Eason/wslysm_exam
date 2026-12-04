import type { Diff, QType, QuestionOption } from "@/lib/question";
import type { SharePreviewMember } from "@/components/teacher/shared/share-helpers";
import type { ResourceAccessRoleClient } from "@/components/teacher/banks/types";

export type BankDetailQuestion = {
  id: number;
  type: QType;
  stem: string;
  options: QuestionOption[] | null;
  answer: unknown;
  difficulty: Diff;
  analysis: string | null;
  textbook: string | null;
  unit: string | null;
  knowledgePoint: string | null;
};

export type FacetBucket = {
  value: string;
  count: number;
};

export type BankDetailMeta = {
  id: number;
  name: string;
  description: string | null;
  allowSelfPractice: boolean;
  ownerName: string;
  ownerDepartmentName: string | null;
  isOwner: boolean;
  accessRole: ResourceAccessRoleClient;
  canWrite: boolean;
  canChangeSubject: boolean;
  canManageChapters: boolean;
  membersPreview: SharePreviewMember[];
  departmentShareNames: string[];
  initialSaved: boolean;
  subjectId: number | null;
  subjectName: string | null;
  subjectColor: string | null;
  allBankTotal: number;
  filteredTotal: number;
};
