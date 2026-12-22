import type { Answers, assess } from "../health";

export type ReportSnapshot = ReturnType<typeof assess>;
type Summary = ReportSnapshot["summary"];
type PublicSummary = Omit<Summary, "period"> & {
  period?: Omit<Summary["period"], "rate" | "requested"> & {
    requested?: never;
  };
};
type ReportEntry = {
  id: string;
  date: string;
  profile: { age: number; height: number; sex: number };
} & (
  | { locked: true; message: string; summary: PublicSummary; full?: never }
  | {
      locked: false;
      summary: Summary | PublicSummary;
      full?: (NonNullable<ReportSnapshot["full"]> & { habits: Answers }) | null;
    }
);
export type AssessmentDraft = {
  id: string;
  version: number;
  answers: Answers;
  weeks: number;
};
export type SessionState = {
  email: string | null;
  member: boolean;
  until?: string | null;
  simulation: boolean;
  demo: boolean;
  emailLogin: boolean;
  temporary?: boolean;
  sitekey?: string;
  draft: AssessmentDraft | null;
  history: ReportEntry[];
};
export type OrderStatus = {
  orderId: string;
  months: number;
  status: "PENDING" | "PAID";
  createdAt: string | null;
  paidAt: string | null;
};
export type PaymentResponse = SessionState & { orderId?: string };
export type ApiError = { error: string };
