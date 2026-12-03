export type SubjectOption = {
  id: number;
  name: string;
  color: string;
};

export type BankSummary = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  visibility: "PRIVATE" | "DEPARTMENT";
  allowSelfPractice: boolean;
  isPinned: boolean;
  isSaved: boolean;
  origin: "own" | "saved" | "shared";
  ownerId: number;
  ownerName: string;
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
};

export type CourseChapterItem = {
  id: number;
  name: string;
  sortOrder: number;
  questionCount: number;
};
