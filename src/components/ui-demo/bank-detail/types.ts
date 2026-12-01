import type { Diff, QType, QuestionOption } from "@/lib/question";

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
  visibility: "PRIVATE" | "DEPARTMENT";
  allowSelfPractice: boolean;
  ownerName: string;
  isOwner: boolean;
  initialSaved: boolean;
  subjectId: number | null;
  subjectName: string | null;
  subjectColor: string | null;
  allBankTotal: number;
  filteredTotal: number;
};
