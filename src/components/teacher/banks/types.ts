import type { SharePreviewMember } from "@/components/teacher/shared/share-helpers";

export type SubjectOption = {
  id: number;
  name: string;
  rawName?: string;
  departmentName?: string | null;
  color: string;
  isOwnDepartment?: boolean;
};

export type ResourceAccessRoleClient = "OWNER" | "MANAGER" | "VIEWER" | "DEPARTMENT";

export type BankSummary = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  allowSelfPractice: boolean;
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
  copiedFromId: number | null;
  copiedFromTeacherName: string | null;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
};

export type BankPayload = {
  ownBanks: BankSummary[];
  savedBanks: BankSummary[];
  sharedBanks: BankSummary[];
  subjects: SubjectOption[];
  formSubjects: SubjectOption[];
};

export type CourseChapterItem = {
  id: number;
  name: string;
  sortOrder: number;
  questionCount: number;
};
