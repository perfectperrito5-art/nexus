export interface UploaderInfo {
  name: string;
  badge?: string;
  customBadge?: string;
  course?: string;
}

/** Shape returned by documents.listDocuments / saved.myLibrary. */
export interface DocumentRow {
  _id: string;
  _creationTime: number;
  title: string;
  description: string;
  category: "past-paper" | "reference-book" | "lecture-notes" | "question-bank";
  course: string;
  courseIds?: string[];
  fileName: string;
  fileType: string;
  fileSize: number;
  status: "pending" | "approved" | "rejected";
  views: number;
  section: "academix" | "literature";
  createdAt: number;
  storageUrl: string | null;
  fileMissing?: boolean;
  saveCount?: number;
  uploader: UploaderInfo | null;
  rejectReason?: string;
  reviewedAt?: number;
}