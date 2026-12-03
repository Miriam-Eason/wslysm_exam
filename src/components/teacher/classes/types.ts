export type MyClassSummary = {
  id: number;
  name: string;
  studentCount: number;
  creatorName: string;
  isCreator: boolean;
};

export type SchoolClassSummary = {
  id: number;
  name: string;
  studentCount: number;
  creatorName: string;
  teaching: boolean;
};

export type ClassDetailMeta = {
  id: number;
  name: string;
  isCreator: boolean;
};

export type ClassStudentItem = {
  id: number;
  studentNo: string;
  name: string;
};
