/** A study note/comment returned by the Convex API (with owner info). */
export interface StudyAnnotation {
  _id: string;
  kind: "comment";
  page: number;
  quote?: string;
  isShared?: boolean;
  note?: string;
  createdAt: number;
  updatedAt: number;
  ownerName?: string;
  mine?: boolean;
}
