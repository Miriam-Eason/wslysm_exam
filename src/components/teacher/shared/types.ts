import type { Diff, QType } from "@/lib/question";

export type ComposerBankOption = {
  id: number;
  name: string;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  subjectDepartmentName?: string | null;
  ownerName: string;
  origin: "own" | "saved" | "shared";
  questionCount: number;
};

export type ComposedPreviewItem = {
  questionId: number;
  bankId: number;
  bankName: string;
  order: number;
  score: number;
  ruleIndex: number;
  type: QType;
  difficulty: Diff;
  unit: string | null;
  knowledgePoint: string | null;
  stem: string;
};

export type ComposeMode = "WHOLE" | "QUICK" | "DETAILED";

export type DimResponse = {
  rawTotal: number;
  total: number;
  duplicateRemoved: number;
  units: { value: string; count: number }[];
  knowledgePoints: { value: string; count: number }[];
  types: { value: QType; count: number }[];
  difficulties: { value: Diff; count: number }[];
};

export type RuleDraft = {
  id: string;
  unit: string; // "__ANY__" | "__EMPTY__" | value
  knowledgePoint: string; // "__ANY__" | "__EMPTY__" | value
  type: "__ANY__" | QType;
  difficulty: "__ANY__" | Diff;
  count: number;
  score: number;
};
