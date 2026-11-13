import { getSafeErrorMessage } from "@/lib/errors";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { api } from "@/convex/_generated/api";
import { useOnline } from "@/hooks/use-online";
import {
  BANK_BACKGROUNDS,
  BANK_FONTS,
  QUESTION_TYPE_META,
} from "@/lib/constants";
import { useMutation, useQuery } from "convex/react";
import { ArrowDown } from "@phosphor-icons/react/dist/csr/ArrowDown";
import { ArrowUp } from "@phosphor-icons/react/dist/csr/ArrowUp";
import { BookOpen } from "@phosphor-icons/react/dist/csr/BookOpen";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { Plus } from "@phosphor-icons/react/dist/csr/Plus";
import { FloppyDisk } from "@phosphor-icons/react/dist/csr/FloppyDisk";
import { Sparkle } from "@phosphor-icons/react/dist/csr/Sparkle";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";

import { X } from "@phosphor-icons/react/dist/csr/X";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";

type QType =
  | "mcq"
  | "true-false"
  | "fill-blank"
  | "short-answer"
  | "essay";

interface DraftQuestion {
  id: string; // local temp id (or server id in edit mode)
  isNew: boolean;
  type: QType;
  prompt: string;
  options: string[];
  correctIndex: number;
  answer: string;
  modelAnswer: string;
  guidingPoints: string;
}

const nextLocalId = (() => {
  let n = 0;
  return () => `local-${++n}`;
})();

function blankQuestion(type: QType): DraftQuestion {
  return {
    id: nextLocalId(),
    isNew: true,
    type,
    prompt: "",
    options: ["", "", "", ""],
    correctIndex: 0,
    answer: "",
    modelAnswer: "",
    guidingPoints: "",
  };
}

const TYPE_ORDER: QType[] = [
  "mcq",
  "true-false",
  "fill-blank",
  "short-answer",
  "essay",
];

export default function BankEditor() {
  const { id } = useParams<{ id: string }>();
  const editing = id !== undefined && id !== "new";
  const navigate = useNavigate();
  const online = useOnline();

  const createBank = useMutation(api.questionBanks.createBank);
  const updateBank = useMutation(api.questionBanks.updateBank);
  const deleteBank = useMutation(api.questionBanks.deleteBank);
  const addQuestion = useMutation(api.questionBanks.addQuestion);
  const updateQuestion = useMutation(api.questionBanks.updateQuestion);
  const deleteQuestion = useMutation(api.questionBanks.deleteQuestion);
  const reorderQuestions = useMutation(api.questionBanks.reorderQuestions);

  const existing = useQuery(
    api.questionBanks.getBank,
    editing && id ? { id: id as never } : "skip",
  );
  const courses = useQuery(api.courses.listCourses);
  const courseSuggestions = useMemo(
    () => (courses ?? []).map((c) => c.name),
    [courses],
  );

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [course, setCourse] = useState("");
  const [module, setModule] = useState("");
  const [year, setYear] = useState("");
  const [font, setFont] = useState("modern");
  const [background, setBackground] = useState("lined");
  const [visibility, setVisibility] = useState<"private" | "shared" | "published">("published");
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [saving, setSaving] = useState(false);
  const loadedRef = useRef(false);

  // Load an existing bank once for editing.
  useEffect(() => {
    if (!existing || loadedRef.current || !editing) return;
    loadedRef.current = true;
    setTitle(existing.title);
    setDescription(existing.description);
    setCourse(existing.course);
    setModule(existing.module ?? "");
    setYear(existing.year ?? "");
    setFont(existing.font);
    setBackground(existing.background);
    setVisibility(existing.visibility);
    setQuestions(
      existing.questions.map((q) => ({
        id: q._id,
        isNew: false,
        type: q.type,
        prompt: q.prompt,
        options:
          q.options && q.options.length >= 2
            ? [...q.options]
            : ["", "", "", ""],
        correctIndex: q.correctIndex ?? 0,
        answer: q.answer ?? "",
        modelAnswer: q.modelAnswer ?? "",
        guidingPoints: q.guidingPoints ?? "",
      })),
    );
  }, [existing, editing]);

  const updateQ = useCallback(
    (qid: string, patch: Partial<DraftQuestion>) => {
      setQuestions((prev) =>
        prev.map((q) => (q.id === qid ? { ...q, ...patch } : q)),
      );
    },
    [],
  );

  const addQ = useCallback((type: QType) => {
    setQuestions((prev) => [...prev, blankQuestion(type)]);
  }, []);

  const moveQ = useCallback((index: number, dir: -1 | 1) => {
    setQuestions((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }, []);

  const removeQ = useCallback((qid: string) => {
    setQuestions((prev) => prev.filter((q) => q.id !== qid));
  }, []);

  const validate = (): string | null => {
    if (title.trim().length < 3) return "Give your question bank a title (at least 3 characters).";
    if (!course.trim()) return "Which course is this for?";
    if (questions.length === 0) return "Add at least one question.";
    for (const q of questions) {
      if (!q.prompt.trim()) return "Every question needs its text.";
      if (q.type === "mcq") {
        const filled = q.options.filter((o) => o.trim());
        if (filled.length < 2) return "Multiple choice needs at least two options.";
      }
      if (q.type === "fill-blank" && !q.answer.trim()) {
        return "Fill-in-the-blank questions need an answer.";
      }
      if (q.type === "true-false" && !q.answer) {
        return "True/False questions need a correct answer.";
      }
    }
    return null;
  };

  const handleSave = async () => {
    if (!online) {
      toast.error("You&apos;re offline.");
      return;
    }
    const problem = validate();
    if (problem) {
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      let bankId: string;
      if (editing && id) {
        await updateBank({
          id: id as never,
          title: title.trim(),
          description: description.trim(),
          course: course.trim(),
          module: module.trim() || undefined,
          year: year.trim() || undefined,
          font,
          background,
          visibility,
        });
        bankId = id;
      } else {
        const created = await createBank({
          title: title.trim(),
          description: description.trim(),
          course: course.trim(),
          module: module.trim() || undefined,
          year: year.trim() || undefined,
          font,
          background,
          visibility,
        });
        bankId = created!._id;
      }

      // Sync questions: new → add; existing → update; removed → delete.
      for (const q of questions) {
        const prompt = q.prompt.trim();
        if (q.isNew) {
          await addQuestion({
            bankId: bankId as never,
            type: q.type,
            prompt,
            ...(q.type === "mcq"
              ? { options: q.options.filter((o) => o.trim()), correctIndex: q.correctIndex }
              : {}),
            ...(q.type === "true-false" || q.type === "fill-blank"
              ? { answer: q.answer.trim() }
              : {}),
            ...(q.type === "short-answer" ? { modelAnswer: q.modelAnswer.trim() } : {}),
            ...(q.type === "essay" ? { guidingPoints: q.guidingPoints.trim() } : {}),
          });
        } else {
          await updateQuestion({
            id: q.id as never,
            prompt,
            ...(q.type === "mcq"
              ? { options: q.options.filter((o) => o.trim()), correctIndex: q.correctIndex }
              : {}),
            ...(q.type === "true-false" || q.type === "fill-blank"
              ? { answer: q.answer.trim() }
              : {}),
            ...(q.type === "short-answer" ? { modelAnswer: q.modelAnswer.trim() } : {}),
            ...(q.type === "essay" ? { guidingPoints: q.guidingPoints.trim() } : {}),
          });
        }
      }
      if (editing) {
        // Delete questions that were removed in the editor.
        const existingIds = existing?.questions.map((q) => q._id) ?? [];
        const keptIds = new Set(
          questions.filter((q) => !q.isNew).map((q) => q.id),
        );
        for (const oldId of existingIds) {
          if (!keptIds.has(oldId)) await deleteQuestion({ id: oldId as never });
        }
        // Persist the on-screen order.
        await reorderQuestions({
          bankId: bankId as never,
          orderedIds: questions
            .filter((q) => !q.isNew)
            .map((q) => q.id) as never,
        });
      }

      toast.success(editing ? "Question bank updated" : "Question bank created");
      navigate(`/bank/${bankId}`);
    } catch (err) {
      console.error("[Nexus] Question bank save failed.");
      toast.error(getSafeErrorMessage(err, "Nexus couldn't save this question bank. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!id || !editing) return;
    try {
      await deleteBank({ id: id as never });
      toast.success("Question bank deleted");
      navigate("/banks");
    } catch (err) {
      toast.error(getSafeErrorMessage(err, "Nexus couldn't delete this question bank. Please try again."));
    }
  };

  const ownerName = existing?.creator?.name;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="annotation text-xl text-muted-foreground">
            Become the lecturer your course needs
          </p>
          <h1 className="font-serif text-3xl font-bold tracking-tight">
            {editing ? "Edit question bank" : "Create a question bank"}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
            Craft revision questions for your course : multiple choice, true/false,
            fill-in-the-blank, short answers or essays : style them with a font
            and paper, then publish so the whole campus can revise.
          </p>
        </div>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? <CircleNotch className="mr-2 size-4 animate-spin" /> : <FloppyDisk className="mr-2 size-4" />}
          Save &amp; preview
        </Button>
      </header>

      {editing && existing === undefined ? (
        <div className="paper-card space-y-4 p-6">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-64" />
          <Skeleton className="mt-4 h-10 w-full rounded-[10px_10px_6px_6px]" />
          <Skeleton className="h-10 w-full rounded-[10px_10px_6px_6px]" />
          <Skeleton className="h-24 w-full rounded-[10px_10px_6px_6px]" />
        </div>
      ) : (
        <>
          {/* ===== Setup card ===== */}
          <Card className="paper-card shadow-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 font-serif text-lg">
                <Sparkle className="size-5 text-primary" /> About this question bank
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="qb-title">Title</Label>
                <Input
                  id="qb-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Data Structures : Midterm Revision"
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label>Course</Label>
                <Input
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="e.g. BSc Computer Science"
                  list="qb-course-suggestions"
                  className="mt-1.5"
                />
                <datalist id="qb-course-suggestions">
                  {courseSuggestions.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>
              <div>
                <Label>Module / unit (optional)</Label>
                <Input
                  value={module}
                  onChange={(e) => setModule(e.target.value)}
                  placeholder="e.g. Data Structures"
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label>Year / exam (optional)</Label>
                <Input
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="e.g. 2024"
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label>Visibility</Label>
                <Select value={visibility} onValueChange={(v) => setVisibility(v as typeof visibility)}>
                  <SelectTrigger className="mt-1.5 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="published">Published : anyone can find it</SelectItem>
                    <SelectItem value="shared">Shared : only people with the link</SelectItem>
                    <SelectItem value="private">Private : just me</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Label>Description (optional)</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Topics covered, how to use it, what to focus on…"
                  className="mt-1.5 min-h-20"
                />
              </div>

              {/* Stationery: font + paper */}
              <div className="sm:col-span-2">
                <Label className="mb-2 block">Stationery style</Label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Font</p>
                    <div className="flex flex-wrap gap-2">
                      {BANK_FONTS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setFont(f.id)}
                          className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                            font === f.id
                              ? "border-ring bg-primary/10 ring-1 ring-ring"
                              : "border-border bg-card hover:border-ring/60"
                          }`}
                        >
                          <span className={`block text-sm font-medium ${qbFontClass(f.id)}`}>
                            {f.label}
                          </span>
                          <span className="block text-[10px] text-muted-foreground">{f.sub}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-muted-foreground">Paper</p>
                    <div className="flex flex-wrap gap-2">
                      {BANK_BACKGROUNDS.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setBackground(b.id)}
                          className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                            background === b.id
                              ? "border-ring ring-1 ring-ring"
                              : "border-border hover:border-ring/60"
                          } ${qbBgClass(b.id)}`}
                        >
                          <span className="block text-sm font-medium">{b.label}</span>
                          <span className="block text-[10px] opacity-70">{b.sub}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* ===== Questions ===== */}
          <Card className="paper-card shadow-none">
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="flex items-center gap-2 font-serif text-lg">
                <BookOpen className="size-5 text-primary" /> Questions ({questions.length})
              </CardTitle>
              <div className="flex flex-wrap gap-1.5">
                {TYPE_ORDER.map((t) => (
                  <Button key={t} variant="outline" size="sm" onClick={() => addQ(t)}>
                    <Plus className="mr-1 size-3.5" />
                    {QUESTION_TYPE_META[t].label}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {questions.length === 0 && (
                <div className="rounded-xl border border-dashed px-6 py-10 text-center text-sm text-muted-foreground">
                  No questions yet : add your first one above. You can mix any
                  question types in one bank, just like a real exam paper.
                </div>
              )}
              {questions.map((q, i) => (
                <QuestionCard
                  key={q.id}
                  q={q}
                  index={i}
                  total={questions.length}
                  onChange={(patch) => updateQ(q.id, patch)}
                  onMove={(dir) => moveQ(i, dir)}
                  onRemove={() => removeQ(q.id)}
                />
              ))}
            </CardContent>
          </Card>

          {/* ===== Footer actions ===== */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {editing && ownerName ? `Authored by ${ownerName} · ` : ""}
              {questions.length} question{questions.length === 1 ? "" : "s"} ready
            </div>
            <div className="flex items-center gap-2">
              {editing && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" className="text-destructive hover:text-destructive">
                      <Trash className="mr-2 size-4" /> Delete bank
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this question bank?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This removes the bank and all its questions for everyone.
                        This cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep it</AlertDialogCancel>
                      <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={handleDelete}>
                        Delete permanently
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
              <Button onClick={handleSave} disabled={saving}>
                {saving ? <CircleNotch className="mr-2 size-4 animate-spin" /> : <FloppyDisk className="mr-2 size-4" />}
                Save &amp; preview
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function qbFontClass(id: string) {
  return `qb-font-${id}`;
}
function qbBgClass(id: string) {
  return `qb-bg-${id}`;
}

function QuestionCard({
  q,
  index,
  total,
  onChange,
  onMove,
  onRemove,
}: {
  q: DraftQuestion;
  index: number;
  total: number;
  onChange: (patch: Partial<DraftQuestion>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const meta = QUESTION_TYPE_META[q.type];
  const Icon = meta.icon;

  const switchType = (t: QType) => {
    onChange({
      type: t,
      options: t === "mcq" ? ["", "", "", ""] : q.options,
      answer: t === "true-false" ? "true" : t === "fill-blank" ? q.answer : "",
      modelAnswer: t === "short-answer" ? q.modelAnswer : "",
      guidingPoints: t === "essay" ? q.guidingPoints : "",
      correctIndex: 0,
    });
  };

  return (
    <div className="rounded-xl border border-border bg-background/60 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 font-serif text-xs font-bold text-primary">
            {index + 1}
          </span>
          <Select value={q.type} onValueChange={(v) => switchType(v as QType)}>
            <SelectTrigger className="h-8 w-44">
              <Icon className="mr-1.5 size-3.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPE_ORDER.map((t) => (
                <SelectItem key={t} value={t}>
                  {QUESTION_TYPE_META[t].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="hidden text-[11px] text-muted-foreground sm:inline">
            {meta.hint}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="size-7" disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp className="size-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="size-7" disabled={index === total - 1} onClick={() => onMove(1)}>
            <ArrowDown className="size-3.5" />
          </Button>
          <Button variant="ghost" size="icon" className="size-7 text-muted-foreground hover:text-destructive" onClick={onRemove}>
            <X className="size-3.5" />
          </Button>
        </div>
      </div>

      <Textarea
        value={q.prompt}
        onChange={(e) => onChange({ prompt: e.target.value })}
        placeholder={
          q.type === "fill-blank"
            ? "Write the sentence with a ___ where the answer goes"
            : "Write the question…"
        }
        className="min-h-20"
      />

      {q.type === "mcq" && (
        <div className="mt-3 flex flex-col gap-2">
          {q.options.map((opt, oi) => (
            <div key={oi} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onChange({ correctIndex: oi })}
                className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                  q.correctIndex === oi
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border text-muted-foreground hover:border-ring"
                }`}
                title="Mark as the correct answer"
              >
                {String.fromCharCode(65 + oi)}
              </button>
              <Input
                value={opt}
                onChange={(e) => {
                  const options = [...q.options];
                  options[oi] = e.target.value;
                  onChange({ options });
                }}
                placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                className="h-9"
              />
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">
            Tap the letter of the correct answer.
          </p>
        </div>
      )}

      {q.type === "true-false" && (
        <div className="mt-3 flex gap-2">
          {["true", "false"].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onChange({ answer: v })}
              className={`rounded-lg border px-4 py-1.5 text-sm font-medium transition-colors ${
                q.answer === v
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border text-muted-foreground hover:border-ring"
              }`}
            >
              {v === "true" ? "True" : "False"}
            </button>
          ))}
        </div>
      )}

      {q.type === "fill-blank" && (
        <div className="mt-3">
          <Label className="text-xs text-muted-foreground">Correct answer</Label>
          <Input
            value={q.answer}
            onChange={(e) => onChange({ answer: e.target.value })}
            placeholder="The word(s) that fill the blank"
            className="mt-1.5 h-9"
          />
        </div>
      )}

      {q.type === "short-answer" && (
        <div className="mt-3">
          <Label className="text-xs text-muted-foreground">Model answer (shown after the student answers)</Label>
          <Textarea
            value={q.modelAnswer}
            onChange={(e) => onChange({ modelAnswer: e.target.value })}
            placeholder="What a strong short answer looks like…"
            className="mt-1.5 min-h-16"
          />
        </div>
      )}

      {q.type === "essay" && (
        <div className="mt-3">
          <Label className="text-xs text-muted-foreground">Guiding points (what the essay should cover)</Label>
          <Textarea
            value={q.guidingPoints}
            onChange={(e) => onChange({ guidingPoints: e.target.value })}
            placeholder="Points to guide the writer : structure, key ideas, examples…"
            className="mt-1.5 min-h-16"
          />
        </div>
      )}
    </div>
  );
}