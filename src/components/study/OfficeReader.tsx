import { TextReader } from "./TextReader";
import { officeFileToText } from "@/lib/office";
import { FileText } from "@phosphor-icons/react/dist/csr/FileText";
import { CircleNotch } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { useEffect, useState } from "react";

interface OfficeReaderProps {
  documentId: string;
  fileType: string;
  blob: Blob;
}

/**
 * Renders Word / PowerPoint / web-page files inside Nexus without any
 * download: the file's text is extracted in the browser and shown through the
 * same study reader (highlights + notes included). Formatting fidelity isn't
 * pixel-perfect — the content is what matters for studying.
 */
export function OfficeReader({ documentId, fileType, blob }: OfficeReaderProps) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  // Reset the extraction result the instant the source blob changes (guarded
  // render-phase adjustment, the project's sanctioned pattern).
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const blobKey = `${fileType}:${blob.size}:${blob.type}`;
  if (loadedKey !== blobKey) {
    setLoadedKey(blobKey);
    setText(null);
    setFailed(false);
  }

  useEffect(() => {
    let alive = true;
    officeFileToText(fileType, blob)
      .then((t) => {
        if (!alive) return;
        if (t) setText(t);
        else setFailed(true);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [fileType, blob]);

  if (failed) {
    return (
      <div className="paper-card flex flex-col items-center gap-3 rounded-2xl px-6 py-16 text-center">
        <FileText className="size-10 text-muted-foreground" />
        <h2 className="font-serif text-xl font-bold">Couldn&apos;t read this file</h2>
        <p className="max-w-md text-sm leading-6 text-muted-foreground">
          Nexus opens Word, PowerPoint and web pages directly in the reader —
          but this one is password-protected, corrupted, or an older binary
          format. Re-save it as a PDF or the modern .docx / .pptx format and
          upload it again.
        </p>
      </div>
    );
  }

  if (text === null) {
    return (
      <div className="paper-card flex h-72 items-center justify-center rounded-2xl">
        <CircleNotch className="size-5 animate-spin text-muted-foreground" />
        <span className="ml-2 text-sm text-muted-foreground">Opening the document…</span>
      </div>
    );
  }

  return (
    <TextReader
      documentId={documentId}
      blob={new Blob([text], { type: "text/plain" })}
    />
  );
}