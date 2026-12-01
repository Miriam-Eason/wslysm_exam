import type { SubjectOption } from "@/components/ui-demo/banks/types";

export type PaperSummary = {
  id: number;
  name: string;
  description: string | null;
  subjectId: number | null;
  subject: string | null;
  subjectColor: string | null;
  visibility: "PRIVATE" | "DEPARTMENT";
  isPinned: boolean;
  isSaved: boolean;
  origin: "own" | "saved" | "shared";
  ownerId: number;
  ownerName: string;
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
