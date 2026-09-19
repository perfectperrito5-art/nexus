import { BadgeChip } from "@/components/BadgeChip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { QUESTION_TYPE_META, timeAgo } from "@/lib/constants";
import { shareNexus } from "@/lib/share";
import { useMutation } from "convex/react";
import { WarningCircle } from "@phosphor-icons/react/dist/csr/WarningCircle";
import { ArrowLeft } from "@phosphor-icons/react/dist/csr/ArrowLeft";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { CaretLeft } from "@phosphor-icons/react/dist/csr/CaretLeft";
import { CaretRight } from "@phosphor-icons/react/dist/csr/CaretRight";
import { Eye } from "@phosphor-icons/react/dist/csr/Eye";
import { GraduationCap } from "@phosphor-icons/react/dist/csr/GraduationCap";
import { Link } from "@phosphor-icons/react/dist/csr/Link";
import { PencilSimple } from "@phosphor-icons/react/dist/csr/PencilSimple";
import { ArrowCounterClockwise } from "@phosphor-icons/react/dist/csr/ArrowCounterClockwise";
import { ShareNetwork } from "@phosphor-icons/react/dist/csr/ShareNetwork";
import { Trophy } from "@phosphor-icons/react/dist/csr/Trophy";
import { XCircle } from "@phosphor-icons/react/dist/csr/XCircle";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";

interface AnswerState {
  picked: number | null; // mcq option index / true-false 0|1
  typed: string; // fill-blank
  revealed: boolean; // short-answer / essay
  correct: boolean | null;
}

export default function BankViewer() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const bank = usePersistentQuery(
    api.questionBanks.getBank,
    id ? { id: id as never } : "skip",
    `bank:${id ?? "none"}`,
  );
  const recordBankView = useMutation(api.questionBanks.recordBankView);
  const saveBank = useMutation(api.questionBanks.saveBank);
  const unsaveBank = useMutation(api.questionBanks.unsaveBank);
  const didRecord = useRef<string | null>(null);

  const [mode, setMode] = useState<"read" | "quiz">("read");
  const [answers, setAnswers] = useState<Record<number, AnswerState>>({});
  const [quizIndex, setQuizIndex] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (bank && didRecord.current !== bank._id) {
      didRecord.current = bank._id;
      void recordBankView({ id: bank._id });
    }
  }, [bank, recordBankView]);

  const questions = useMemo(() => bank?.questions ?? [], [bank]);

  const isAuthor = user != null && bank != null && bank.createdBy === user._id;
  const isStaff = user?.role === "admin" || user?.role === "superadmin";

  const resetQuiz = () => {
    setAnswers({});
    setQuizIndex(0);
    setFinished(false);
  };

  const startQuiz = () => {
    setMode("quiz");
    resetQuiz();
  };

  const current = questions[quizIndex];

  const pickAnswer = (index: number, value: number | string) => {
    setAnswers((prev) => {
      const cur = prev[quizIndex] ?? {
        picked: null,
        typed: "",
        revealed: false,
        correct: null,
      };
      let correct: boolean | null = null;
      if (current.type === "mcq" && typeof value === "number") {
        correct = value === (current.correctIndex ?? -1);
      }
      if (current.type === "true-false" && typeof value === "number") {
        correct = value === (current.answer === "true" ? 0 : 1);
      }
      if (current.type === "fill-blank" && typeof value === "string") {
        const expected = (current.answer ?? "").trim().toLowerCase();
        correct = expected !== "" && value.trim().toLowerCase() === expected;
      }
      return {
        ...prev,
        [quizIndex]: { ...cur, picked: typeof value === "number" ? value : cur.picked, typed: typeof value === "string" ? value : cur.typed, correct },
      };
    });
  };

  const revealAnswer = () => {
    setAnswers((prev) => {
      const cur = prev[quizIndex] ?? { picked: null, typed: "", revealed: false, correct: null };
      return { ...prev, [quizIndex]: { ...cur, revealed: true } };
    });
  };

  const handleSave = async () => {
    if (!bank) return;
    try {
      if (bank.savedByMe) {
        await unsaveBank({ bankId: bank._id });
        toast.success("Removed from your shelf");
      } else {
        await saveBank({ bankId: bank._id });
        toast.success("Saved to your question shelf", {
          description: "Find it anytime on your profile.",
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update your shelf");
    }
  };

  const handleShare = async () => {
    if (!bank) return;
    const res = await shareNexus(bank.title, `/bank/${bank._id}`);
    if (res === "shared") {
      toast.success("Shared — friends need a Nexus account to open it");
    } else if (res === "copied") {
      toast.success("Link copied", {
        description: "Friends need a Nexus account to view it.",
      });
    } else {
      toast.error("Could not share right now");
    }
  };

  // Quiz scoring (auto-gradeable types only).
  const score = useMemo(() => {
    let correct = 0;
    let total = 0;
    for (let i = 0; i < questions.length; i++) {
      const t = questions[i].type;
      if (t !== "mcq" && t !== "true-false" && t !== "fill-blank") continue;
      total += 1;
      const a = answers[i];
      if (a?.correct === true) correct += 1;
    }
    return { correct, total };
  }, [questions, answers]);

  if (bank === undefined) {
    return (
      <div className="flex flex-col gap-4">
        <BackButton />
        <div className="paper-card rounded-2xl p-6">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="mt-3 h-4 w-1/3" />
          <Skeleton className="mt-6 h-64 w-full" />
        </div>
      </div>
    );
  }

  if (bank === null) {
    return (
      <div className="flex flex-col gap-4">
        <BackButton />
        <div className="paper-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
          <WarningCircle className="size-10 text-muted-foreground" />
          <h1 className="font-serif text-2xl font-bold">Question bank not available</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            It may be private, or it no longer exists.
          </p>
          <Button onClick={() => navigate("/banks")} className="mt-2">
            Browse question banks
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <BackButton />

      {/* ===== Header ===== */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
              <GraduationCap className="size-3" /> Question bank
            </span>
            {bank.visibility === "private" && (
              <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                Private
              </span>
            )}
            {bank.visibility === "shared" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                <Link className="size-3" /> Link-only
              </span>
            )}
          </div>
          <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight sm:text-3xl">{bank.title}</h1>
          <p className="mt-1 text-sm font-medium text-primary">{bank.course}</p>
          {bank.module || bank.year ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {[bank.module, bank.year].filter(Boolean).join(" · ")}
            </p>
          ) : null}
          {bank.description && (
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{bank.description}</p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <CheckCircle className="size-3.5" /> {questions.length} questions
            </span>
            <span className="flex items-center gap-1">
              <Eye className="size-3.5" /> {bank.views} views
            </span>
            <span className="flex items-center gap-1">
              <BookmarkSimple className="size-3.5" /> {bank.saveCount} saved
            </span>
            <span>{timeAgo(bank.createdAt)}</span>
            {bank.creator && (
              <span className="flex items-center gap-1.5">
                by <span className="font-medium text-foreground">{bank.creator.name}</span>
                <BadgeChip badge={bank.creator.badge} customBadge={bank.creator.customBadge} />
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button variant={bank.savedByMe ? "secondary" : "default"} onClick={handleSave}>
            <BookmarkSimple className="mr-2 size-4" />
            {bank.savedByMe ? "Saved" : "Save to shelf"}
          </Button>
          <Button variant="outline" onClick={handleShare}>
            <ShareNetwork className="mr-2 size-4" /> Share
          </Button>
          {(isAuthor || isStaff) && (
            <Button variant="outline" onClick={() => navigate(`/bank/${bank._id}/edit`)}>
              <PencilSimple className="mr-2 size-4" /> Edit
            </Button>
          )}
        </div>
      </div>

      {/* ===== Mode switch ===== */}
      {questions.length > 0 && (
        <div className="flex gap-2">
          <Button
            variant={mode === "read" ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setMode("read");
            }}
          >
            Read all
          </Button>
          <Button
            variant={mode === "quiz" ? "default" : "outline"}
            size="sm"
            onClick={startQuiz}
          >
            <Trophy className="mr-1.5 size-4" /> Quiz yourself
          </Button>
        </div>
      )}

      {/* ===== Read mode ===== */}
      {mode === "read" && (
        <div className={`qb-bg-${bank.background} rounded-2xl p-6 shadow-sm sm:p-8 ${qbFont(bank.font)}`}>
          <div className="mb-6 border-b border-black/10 pb-4">
            <h2 className="text-xl font-bold">{bank.title}</h2>
            <p className="mt-1 text-sm opacity-70">
              {bank.course}
              {bank.module ? ` · ${bank.module}` : ""}
              {bank.year ? ` · ${bank.year}` : ""}
            </p>
          </div>
          {questions.length === 0 ? (
            <p className="text-sm opacity-70">This question bank has no questions yet.</p>
          ) : (
            <div className="flex flex-col gap-6">
              {questions.map((q, i) => (
                <ReadQuestion key={q._id} q={q} index={i} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== Quiz mode ===== */}
      {mode === "quiz" &&
        (finished ? (
          <QuizSummary
            score={score}
            total={questions.length}
            onRestart={resetQuiz}
            onBack={() => setMode("read")}
          />
        ) : current ? (
          <QuizQuestion
            q={current}
            index={quizIndex}
            total={questions.length}
            answer={answers[quizIndex]}
            onPick={pickAnswer}
            onReveal={revealAnswer}
            onPrev={() => {
              if (quizIndex > 0) setQuizIndex((i) => i - 1);
            }}
            onNext={() => {
              if (quizIndex < questions.length - 1) {
                setQuizIndex((i) => i + 1);
              } else {
                setFinished(true);
              }
            }}
          />
        ) : null)}
    </div>
  );
}

function qbFont(id: string) {
  return `qb-font-${id}`;
}

function ReadQuestion({ q, index }: { q: { _id: string; type: string; prompt: string; options?: string[]; correctIndex?: number; answer?: string; modelAnswer?: string; guidingPoints?: string }; index: number }) {
  const [showAnswer, setShowAnswer] = useState(false);
  const meta = QUESTION_TYPE_META[q.type] ?? { label: "Question", hint: "", icon: CheckCircle };
  const Icon = meta.icon;

  return (
    <div>
      <div className="flex items-start gap-3">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-black/10 text-xs font-bold">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center gap-2">
            <Icon className="size-3.5 opacity-60" />
            <span className="text-[11px] font-semibold uppercase tracking-wider opacity-60">
              {meta.label}
            </span>
          </div>
          <p className="whitespace-pre-wrap text-[15px] leading-7">{q.prompt}</p>

          {q.type === "mcq" && q.options && (
            <div className="mt-3 flex flex-col gap-2">
              {q.options.map((opt, oi) => (
                <div
                  key={oi}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm ${
                    showAnswer && oi === q.correctIndex
                      ? "border-emerald-500/60 bg-emerald-500/10 font-medium"
                      : "border-black/10"
                  }`}
                >
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-black/10 text-[11px] font-bold">
                    {String.fromCharCode(65 + oi)}
                  </span>
                  {opt}
                  {showAnswer && oi === q.correctIndex && (
                    <CheckCircle className="ml-auto size-4 shrink-0 text-emerald-600" />
                  )}
                </div>
              ))}
            </div>
          )}

          {q.type === "true-false" && (
            <div className="mt-3 flex gap-2">
              {["True", "False"].map((v, vi) => (
                <span
                  key={v}
                  className={`rounded-lg border px-4 py-1.5 text-sm ${
                    showAnswer && (q.answer === "true" ? vi === 0 : vi === 1)
                      ? "border-emerald-500/60 bg-emerald-500/10 font-medium"
                      : "border-black/10"
                  }`}
                >
                  {v}
                </span>
              ))}
            </div>
          )}

          <div className="qb-answer mt-3 rounded-lg px-3 py-2">
            <button
              type="button"
              onClick={() => setShowAnswer((s) => !s)}
              className="text-xs font-semibold underline underline-offset-2 opacity-80"
            >
              {showAnswer ? "Hide answer" : "Show answer"}
            </button>
            {showAnswer && (
              <div className="mt-1.5 text-sm leading-6">
                {q.type === "mcq" && (
                  <p>
                    <span className="font-semibold">Answer:</span>{" "}
                    {q.options?.[q.correctIndex ?? 0] ?? "—"}
                  </p>
                )}
                {q.type === "true-false" && (
                  <p>
                    <span className="font-semibold">Answer:</span>{" "}
                    {q.answer === "true" ? "True" : "False"}
                  </p>
                )}
                {q.type === "fill-blank" && (
                  <p>
                    <span className="font-semibold">Answer:</span> {q.answer}
                  </p>
                )}
                {q.type === "short-answer" && (
                  <div>
                    <p className="font-semibold">Model answer</p>
                    <p className="whitespace-pre-wrap">{q.modelAnswer || "—"}</p>
                  </div>
                )}
                {q.type === "essay" && (
                  <div>
                    <p className="font-semibold">Guiding points</p>
                    <p className="whitespace-pre-wrap">{q.guidingPoints || "—"}</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function QuizQuestion({
  q,
  index,
  total,
  answer,
  onPick,
  onReveal,
  onPrev,
  onNext,
}: {
  q: { _id: string; type: string; prompt: string; options?: string[]; correctIndex?: number; answer?: string; modelAnswer?: string; guidingPoints?: string };
  index: number;
  total: number;
  answer: AnswerState | undefined;
  onPick: (index: number, value: number | string) => void;
  onReveal: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const meta = QUESTION_TYPE_META[q.type] ?? { label: "Question", hint: "", icon: CheckCircle };
  const Icon = meta.icon;
  const answered = answer?.correct != null || answer?.revealed;

  return (
    <div className="paper-card rounded-2xl p-6 sm:p-8">
      <div className="mb-5 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Question {index + 1} of {total}
        </span>
        <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
          <Icon className="size-3" /> {meta.label}
        </span>
      </div>

      <p className="whitespace-pre-wrap font-serif text-lg leading-8">{q.prompt}</p>

      {q.type === "mcq" && q.options && (
        <div className="mt-5 flex flex-col gap-2">
          {q.options.map((opt, oi) => {
            const isPicked = answer?.picked === oi;
            const isCorrect = oi === q.correctIndex;
            let style = "border-border hover:border-ring";
            if (answer?.correct != null) {
              if (isCorrect) style = "border-emerald-500/70 bg-emerald-500/10";
              else if (isPicked) style = "border-red-500/70 bg-red-500/10";
              else style = "border-border opacity-60";
            } else if (isPicked) {
              style = "border-primary bg-primary/10";
            }
            return (
              <button
                key={oi}
                type="button"
                disabled={answer?.correct != null}
                onClick={() => onPick(oi, oi)}
                className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors ${style}`}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">
                  {String.fromCharCode(65 + oi)}
                </span>
                {opt}
                {answer?.correct != null && isCorrect && (
                  <CheckCircle className="ml-auto size-4 shrink-0 text-emerald-600" />
                )}
                {answer?.correct != null && isPicked && !isCorrect && (
                  <XCircle className="ml-auto size-4 shrink-0 text-red-500" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {q.type === "true-false" && (
        <div className="mt-5 flex gap-2">
          {["True", "False"].map((v, vi) => {
            const isPicked = answer?.picked === vi;
            const isCorrect = (q.answer === "true" ? 0 : 1) === vi;
            let style = "border-border hover:border-ring";
            if (answer?.correct != null) {
              if (isCorrect) style = "border-emerald-500/70 bg-emerald-500/10";
              else if (isPicked) style = "border-red-500/70 bg-red-500/10";
              else style = "border-border opacity-60";
            } else if (isPicked) {
              style = "border-primary bg-primary/10";
            }
            return (
              <button
                key={v}
                type="button"
                disabled={answer?.correct != null}
                onClick={() => onPick(vi, vi)}
                className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${style}`}
              >
                {v}
              </button>
            );
          })}
        </div>
      )}

      {q.type === "fill-blank" && (
        <div className="mt-5">
          <input
            value={answer?.typed ?? ""}
            onChange={(e) => onPick(0, e.target.value)}
            disabled={answer?.correct != null}
            placeholder="Type your answer…"
            className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
          />
          {answer?.correct != null && (
            <p className={`mt-2 text-sm ${answer.correct ? "text-emerald-600" : "text-red-500"}`}>
              {answer.correct ? (
                <span className="flex items-center gap-1.5">
                  <CheckCircle className="size-4" /> Correct!
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <XCircle className="size-4" /> Not quite — the answer is “{q.answer}”.
                </span>
              )}
            </p>
          )}
        </div>
      )}

      {(q.type === "short-answer" || q.type === "essay") && (
        <div className="mt-5">
          <Button variant="outline" size="sm" onClick={onReveal} disabled={answer?.revealed}>
            {answer?.revealed ? "Answer shown" : "I'm done — show the answer"}
          </Button>
          {answer?.revealed && (
            <div className="qb-answer mt-3 rounded-xl border border-border px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {q.type === "essay" ? "Guiding points" : "Model answer"}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-6">
                {q.type === "essay" ? q.guidingPoints || "—" : q.modelAnswer || "—"}
              </p>
            </div>
          )}
        </div>
      )}

      {q.type === "short-answer" && answer?.revealed && q.modelAnswer && (
        <p className="mt-2 text-[11px] text-muted-foreground">
          Compare your answer against the model — did you cover the key ideas?
        </p>
      )}

      <div className="mt-6 flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={onPrev} disabled={index === 0}>
          <CaretLeft className="mr-1 size-4" /> Previous
        </Button>
        <Button size="sm" onClick={onNext} disabled={!answered}>
          {index === total - 1 ? "Finish" : "Next"}
          <CaretRight className="ml-1 size-4" />
        </Button>
      </div>
      {!answered && (
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Answer (or reveal) before moving on.
        </p>
      )}
    </div>
  );
}

function QuizSummary({
  score,
  onRestart,
  onBack,
}: {
  score: { correct: number; total: number };
  total: number;
  onRestart: () => void;
  onBack: () => void;
}) {
  const pct = score.total > 0 ? Math.round((score.correct / score.total) * 100) : 0;
  const message =
    pct >= 80
      ? "Outstanding! You know this material cold. 🔥"
      : pct >= 50
        ? "Solid effort — review the ones you missed and go again."
        : "Every attempt counts. Read the bank again, then retry.";

  return (
    <div className="paper-card flex flex-col items-center gap-4 rounded-2xl px-6 py-12 text-center">
      <span className="text-primary">
        <Trophy className="size-14" weight="duotone" />
      </span>
      <h2 className="font-serif text-2xl font-bold">Quiz complete</h2>
      <p className="text-sm text-muted-foreground">{message}</p>
      <p className="font-serif text-4xl font-bold text-primary">
        {score.correct}
        <span className="text-xl text-muted-foreground">
          {" "}
          / {score.total} auto-graded
        </span>
      </p>
      <p className="max-w-sm text-xs text-muted-foreground">
        Short answers and essays don't count toward the score — compare them
        against the model answers to judge yourself.
      </p>
      <div className="mt-2 flex gap-2">
        <Button onClick={onRestart}>
          <ArrowCounterClockwise className="mr-2 size-4" /> Try again
        </Button>
        <Button variant="outline" onClick={onBack}>
          <ArrowLeft className="mr-2 size-4" /> Back to reading
        </Button>
      </div>
    </div>
  );
}

function BackButton() {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(-1)}
      className="flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" /> Back
    </button>
  );
}