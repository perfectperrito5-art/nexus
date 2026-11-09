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
import { NexusIcon } from "@/components/icons/NexusIcon";
import { Badge } from "@/components/ui/badge";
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
import { api } from "@/convex/_generated/api";
import { useAuth } from "@/hooks/use-auth";
import { usePersistentQuery } from "@/hooks/use-persistent-query";
import { useCourseCodes } from "@/hooks/use-course-codes";
import { CATEGORIES, categoryMeta, COURSES, formatBytes, timeAgo, YEARS_OF_STUDY, type DocCategory } from "@/lib/constants";
import { prepareImage } from "@/lib/image";
import { useMutation, useQuery } from "convex/react";
import { motion } from "framer-motion";
import { CheckCircle } from "@phosphor-icons/react/dist/csr/CheckCircle";
import { CloudArrowUp } from "@phosphor-icons/react/dist/csr/CloudArrowUp";
import { FileArrowUp } from "@phosphor-icons/react/dist/csr/FileArrowUp";
import { FileX } from "@phosphor-icons/react/dist/csr/FileX";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { Trash } from "@phosphor-icons/react/dist/csr/Trash";
import { X } from "@phosphor-icons/react/dist/csr/X";
import { useCallback, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

const MAX_DOCUMENT_SIZE = 40 * 1024 * 1024;
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGE_COUNT = 20;
const MAX_IMAGE_BATCH_SIZE = 100 * 1024 * 1024;
const ALLOWED = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/markdown",
  "text/html",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/heic",
  "image/heif",
]);

// Some phones report an empty type for HEIC — infer from the extension.
const EXT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  md: "text/markdown",
  html: "text/html",
  htm: "text/html",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  heic: "image/heic",
  heif: "image/heif",
};

const effectiveType = (file: File) => {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TYPES[ext] ?? "";
};

interface PickFile {
  files: File[];
  title: string;
  category: DocCategory;
  courses: string[];
  yearOfStudy: string;
  description: string;
  uploading: boolean;
}

const MAX_COURSES = 6;

function uploadBlob(
  url: string,
  blob: Blob,
  type: string,
  onProgress: (loaded: number, total: number) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", type);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded, event.total);
    };
    xhr.onerror = () => reject(new Error("Network error while uploading"));
    xhr.onabort = () => reject(new Error("Upload was cancelled"));
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error("Storage upload failed (" + xhr.status + ")"));
        return;
      }
      try {
        const body = JSON.parse(xhr.responseText) as { storageId?: string };
        if (!body.storageId) throw new Error("Storage did not return a file ID");
        resolve(body.storageId);
      } catch {
        reject(new Error("Storage returned an invalid upload response"));
      }
    };
    xhr.send(blob);
  });
}

export default function Upload() {
  const { user } = useAuth();
  const generateUploadUrl = useMutation(api.documents.generateUploadUrl);
  const createDocument = useMutation(api.documents.createDocument);
  const registerStagedUpload = useMutation(api.documents.registerStagedUpload);
  const cleanupStagedUploads = useMutation(api.documents.cleanupStagedUploads);
  const deleteDocument = useMutation(api.documents.deleteDocument);
  const myUploads = usePersistentQuery(
    api.documents.myUploads,
    {},
    `my-uploads:${user?._id ?? "none"}`,
  );

  const [draft, setDraft] = useState<PickFile | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{
    completed: number;
    total: number;
    currentName: string;
    currentPercent: number;
    stage: "optimizing" | "uploading";
  } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [customCourseOpen, setCustomCourseOpen] = useState(false);
  const [customCourse, setCustomCourse] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Official catalogue from the admin + the classic defaults; “Other” lets
  // members type a brand-new programme freely (flexible by design).
  const adminCourses = useQuery(api.courses.listCourses);
  const allCourses = useMemo(() => {
    const fromAdmin = (adminCourses ?? []).map((c) => c.name);
    const merged = [...fromAdmin];
    for (const c of COURSES) if (!merged.includes(c)) merged.push(c);
    return merged;
  }, [adminCourses]);
  const { labels: courseLabels } = useCourseCodes();

  const acceptFiles = useCallback((list: FileList | null | undefined) => {
    if (!list || list.length === 0) return;
    const files = Array.from(list);
    const allImages = files.every((f) => effectiveType(f).startsWith("image/"));
    if (files.length > 1 && !allImages) {
      toast.error("Can&apos;t mix that", {
        description:
          "Upload one document at a time : or several photos, which become the pages of one document.",
      });
      return;
    }
    for (const f of files) {
      const type = effectiveType(f);
      if (!ALLOWED.has(type)) {
        toast.error("Unsupported file type", {
          description: "Please upload a PDF, Word, PowerPoint, text or photo file.",
        });
        return;
      }
      const limit = type.startsWith("image/") ? MAX_IMAGE_SIZE : MAX_DOCUMENT_SIZE;
      if (f.size > limit) {
        toast.error("File too large", {
          description: type.startsWith("image/") ? "Each image must be 10 MB or smaller." : "Documents must be 40 MB or smaller.",
        });
        return;
      }
    }
    if (allImages) {
      const total = files.reduce((sum, file) => sum + file.size, 0);
      if (files.length > MAX_IMAGE_COUNT) {
        toast.error("Too many pages", { description: "A past paper can contain up to 20 images." });
        return;
      }
      if (total > MAX_IMAGE_BATCH_SIZE) {
        toast.error("Image batch too large", { description: "The combined image selection must be 100 MB or smaller." });
        return;
      }
    }
    const first = files[0];
    setDraft({
      files,
      title: first.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim(),
      category: "past-paper",
      courses: [],
      yearOfStudy: "",
      description: "",
      uploading: false,
    });
  }, []);

  const handleUpload = async () => {
    if (!draft || draft.uploading) return;
    if (!draft.title.trim() || draft.title.trim().length < 3) {
      toast.error("Give it a title", { description: "Title must be at least 3 characters." });
      return;
    }
    if (draft.courses.length === 0) {
      toast.error("Pick a programme", {
        description: "Which course(s) does this file belong to?",
      });
      return;
    }
    setDraft({ ...draft, uploading: true });
    try {
      const storageIds: string[] = [];
      let fileType = "";
      let totalBytes = 0;
      for (const f of draft.files) {
        let payload: { blob: Blob; type: string } = { blob: f, type: effectiveType(f) };
        if (payload.type.startsWith("image/")) {
          // Downscale/re-encode photos before they hit storage — keeps
          // uploads fast and the library storage bill lean.
          const prepared = await prepareImage(f);
          if (!prepared) {
            toast.error("Couldn&apos;t read a photo", {
              description:
                "This device can't decode that photo (often HEIC) : convert it to JPG and try again.",
            });
            setDraft((d) => (d ? { ...d, uploading: false } : d));
            return;
          }
          payload = prepared;
        }
        if (!fileType) fileType = payload.type;
        const uploadUrl = await generateUploadUrl();
        const result = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": payload.type },
          body: payload.blob,
        });
        if (!result.ok) throw new Error("Storage upload failed");
        const { storageId } = (await result.json()) as { storageId: string };
        storageIds.push(storageId);
        totalBytes += payload.blob.size;
      }

      await createDocument({
        title: draft.title.trim(),
        description: draft.description.trim(),
        category: draft.category,
        courses: draft.courses,
        yearOfStudy: draft.yearOfStudy || undefined,
        fileName: draft.files[0].name,
        fileType,
        fileSize: totalBytes,
        storageId: storageIds[0] as never,
        storageIds: storageIds.slice(1) as never,
      });

      toast.success("Uploaded!", {
        description:
          "Your file was added. If admin approval is on, it will go live as soon as it's reviewed.",
      });
      setDraft(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      console.error(err);
      toast.error("Upload failed", {
        description: err instanceof Error ? err.message : "Something went wrong : try again.",
      });
      setDraft((d) => (d ? { ...d, uploading: false } : d));
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <header>
        <p className="annotation text-xl text-muted-foreground">Give back to campus</p>
        <h1 className="font-serif text-3xl font-bold tracking-tight">Upload a file</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
           
        </p>
      </header>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          acceptFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className="paper-card paper-card-dashed group flex cursor-pointer flex-col items-center justify-center gap-3 border-2 px-6 py-14 text-center transition-colors hover:border-ring"
        style={dragOver ? { borderColor: "var(--ring)", background: "color-mix(in srgb, var(--ring) 6%, var(--card))" } : undefined}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.html,.htm,.jpg,.jpeg,.png,.webp,.gif,.bmp,.heic,.heif"
          multiple
          className="hidden"
          onChange={(e) => acceptFiles(e.target.files)}
        />
        <motion.span
          animate={dragOver ? { scale: 1.08 } : { scale: 1 }}
          className="nexus-ico-host inline-block text-primary"
        >
          <CloudArrowUp className="size-16" weight="duotone" />
        </motion.span>
        <div>
          <p className="font-serif text-lg font-semibold">
            {dragOver ? "Drop it here!" : "Drag & drop your file"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            or <span className="text-primary underline underline-offset-2">browse</span> from your device
          </p>
        </div>
        <p className="text-[11px] text-muted-foreground">
          PDF, Word, PowerPoint, text, MD or photos (photos become pages), up to 30 MB.
        </p>
      </div>

      {/* Draft form */}
      {draft && (
        <Card className="paper-card shadow-none">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="flex items-center gap-2 font-serif text-lg">
              <CheckCircle className="size-5 text-primary" />
              {draft.files.length > 1
                ? `${draft.files.length} photos`
                : draft.files[0].name}
              <span className="text-xs font-normal text-muted-foreground">
                {formatBytes(draft.files.reduce((sum, f) => sum + f.size, 0))}
              </span>
            </CardTitle>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setDraft(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
              disabled={draft.uploading}
            >
              <X className="size-4" />
            </Button>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {draft.files.length > 1 && (
              <p className="text-xs text-muted-foreground sm:col-span-2">
                📷 Your {draft.files.length} images/pages are in one document.
              </p>
            )}
            <div className="sm:col-span-2">
              <Label htmlFor="up-title">Title</Label>
              <Input
                id="up-title"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="e.g. CS 201 : Data Structures Past Paper 2024"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label>Category</Label>
              <Select
                value={draft.category}
                onValueChange={(v) => setDraft({ ...draft, category: v as DocCategory })}
              >
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Year of study</Label>
              <Select
                value={draft.yearOfStudy || "__none"}
                onValueChange={(v) =>
                  setDraft({ ...draft, yearOfStudy: v === "__none" ? "" : v })
                }
              >
                <SelectTrigger className="mt-1.5 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">Any year</SelectItem>
                  {YEARS_OF_STUDY.map((y) => (
                    <SelectItem key={y} value={y}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <Label>Programme(s)</Label>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {draft.courses.map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                  >
                    {c}
                    <button
                      type="button"
                      disabled={draft.uploading}
                      onClick={() =>
                        setDraft({
                          ...draft,
                          courses: draft.courses.filter((x) => x !== c),
                        })
                      }
                      aria-label={`Remove ${c}`}
                      className="rounded-full p-0.5 transition-colors hover:bg-primary/20"
                    >
                      <X className="size-3" />
                    </button>
                  </span>
                ))}
                {draft.courses.length < MAX_COURSES && (
                  <Select
                    value=""
                    onValueChange={(v) => {
                      if (v === "__custom") {
                        setCustomCourseOpen(true);
                      } else if (v && !draft.courses.includes(v)) {
                        setDraft({ ...draft, courses: [...draft.courses, v] });
                      }
                    }}
                  >
                    <SelectTrigger className="w-60">
                      <SelectValue
                        placeholder={draft.courses.length ? "Add another course…" : "Pick a course…"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {allCourses
                        .filter((c) => !draft.courses.includes(c))
                        .map((c) => (
                          <SelectItem key={c} value={c}>
                            {c}
                          </SelectItem>
                        ))}
                      <SelectItem value="__custom">Other : type it…</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>
              {customCourseOpen && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const v = customCourse.trim();
                    if (v && !draft.courses.includes(v)) {
                      setDraft({ ...draft, courses: [...draft.courses, v] });
                    }
                    setCustomCourse("");
                    setCustomCourseOpen(false);
                  }}
                  className="mt-2 flex max-w-md gap-2"
                >
                  <Input
                    value={customCourse}
                    onChange={(e) => setCustomCourse(e.target.value)}
                    placeholder="Type the course name, e.g. BSc in Pharmacy"
                    autoFocus
                  />
                  <Button type="submit" size="sm" variant="outline" className="shrink-0">
                    Add course
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setCustomCourse("");
                      setCustomCourseOpen(false);
                    }}
                    className="shrink-0"
                  >
                    Cancel
                  </Button>
                </form>
              )}
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="up-desc">Description (optional)</Label>
              <Textarea
                id="up-desc"
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                placeholder="Year, semester, lecturer, exam type… any info that helps your fellow student."
                className="mt-1.5 min-h-24"
              />
            </div>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Button onClick={handleUpload} disabled={draft.uploading}>
                {draft.uploading ? (
                  <>
                    <CircleNotch className="mr-2 size-4 animate-spin" /> Uploading…
                  </>
                ) : (
                  <>
                    <FileArrowUp className="mr-2 size-4" /> Publish to Academics
                  </>
                )}
              </Button>
              <span className="text-xs text-muted-foreground">
                Uploads are checked by admins before they go live.
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* My uploads */}
      <section>
        <h2 className="mb-4 font-serif text-2xl font-bold tracking-tight">My uploads</h2>
        {!myUploads ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : myUploads.length === 0 ? (
          <div className="paper-card paper-card-dashed px-6 py-10 text-center text-sm text-muted-foreground">
            You haven&apos;t uploaded anything yet. Your contribution starts here. 📚
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {myUploads.map((doc) => {
              const meta = categoryMeta(doc.category);
              return (
                <div key={doc._id} className="paper-card flex items-center gap-4 p-4">
                  <span
                    className="nexus-ico-host inline-block shrink-0"
                    style={{ color: meta.color }}
                  >
                    <NexusIcon name={meta.nexusIcon} size={26} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-serif font-semibold">{doc.title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {courseLabels(
                        (doc as { courseIds?: string[] }).courseIds?.length
                          ? (doc as { courseIds: string[] }).courseIds
                          : [doc.course],
                      ).join(" · ")}{" "}
                      · {formatBytes(doc.fileSize)} · {timeAgo(doc.createdAt)}
                    </p>
                  </div>
                  {doc.fileMissing ? (
                    <Badge className="flex items-center gap-1 bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300">
                      <FileX className="size-3" /> File data missing
                    </Badge>
                  ) : (
                    <StatusChip status={doc.status} rejectReason={doc.rejectReason} />
                  )}
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash className="size-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Remove “{doc.title}”?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Only you (the uploader) or an admin can delete this file. This cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Keep it</AlertDialogCancel>
                        <AlertDialogAction
                          className="bg-destructive text-white hover:bg-destructive/90"
                          onClick={async () => {
                            try {
                              await deleteDocument({ id: doc._id });
                              toast.success("File removed");
                            } catch (err) {
                              toast.error(
                                err instanceof Error ? err.message : "Could not remove file",
                              );
                            }
                          }}
                        >
                          Delete file
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function StatusChip({ status, rejectReason }: { status: string; rejectReason?: string }) {
  if (status === "approved") {
    return (
      <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
        Live in Academics
      </Badge>
    );
  }
  if (status === "pending") {
    return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">Pending review</Badge>;
  }
  return (
    <Badge className="flex items-center gap-1 bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300">
      <FileX className="size-3" />
      {rejectReason ? `Rejected: ${rejectReason}` : "Rejected"}
    </Badge>
  );
}