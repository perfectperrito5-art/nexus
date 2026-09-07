/**
 * Reads Word / PowerPoint / HTML files directly in the browser — no external
 * conversion service, no downloads. docx and pptx are zip archives, so we
 * parse the central directory ourselves and inflate the XML we need (the
 * platform's native DecompressionStream). Layout fidelity is lost, but the
 * content — which is what a student studies — comes through cleanly.
 */

async function inflateRaw(
  data: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot decompress Office files");
  }
  const stream = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const out = await new Response(stream).arrayBuffer();
  return new Uint8Array(out);
}

/** Read every entry of a zip file into a name → bytes map. */
export async function readZipEntries(
  buffer: ArrayBuffer,
): Promise<Map<string, Uint8Array>> {
  const entries = new Map<string, Uint8Array>();
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Locate the End Of Central Directory record (scan backwards).
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) throw new Error("Not a zip archive");

  const count = view.getUint16(eocd + 10, true);
  const cdOffset = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder("utf-8");
  let p = cdOffset;

  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break; // central dir signature
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOffset = view.getUint32(p + 42, true);
    const name = decoder.decode(bytes.slice(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;

    const lhNameLen = view.getUint16(localOffset + 26, true);
    const lhExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lhNameLen + lhExtraLen;
    const data = bytes.slice(dataStart, dataStart + compSize);

    if (method === 0) {
      entries.set(name, data); // stored
    } else if (method === 8) {
      entries.set(name, await inflateRaw(data)); // deflated
    }
  }
  return entries;
}

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

/** Extract the paragraph text of a .docx (word/document.xml). */
export function docxToText(zip: Map<string, Uint8Array>): string | null {
  const entry = zip.get("word/document.xml");
  if (!entry) return null;
  const doc = new DOMParser().parseFromString(
    new TextDecoder("utf-8").decode(entry),
    "application/xml",
  );
  const paras = Array.from(doc.getElementsByTagNameNS(W_NS, "p"));
  if (paras.length === 0) return null;
  const lines = paras.map((p) => {
    const parts: string[] = [];
    for (const node of Array.from(p.childNodes)) {
      if (node.nodeType !== 1) continue;
      const el = node as Element;
      const local = el.localName;
      if (local === "t") parts.push(el.textContent ?? "");
      else if (local === "tab") parts.push("\t");
      else if (local === "br") parts.push("\n");
      else if (local === "pPr") {
        /* formatting — skip */
      } else {
        const t = Array.from(el.getElementsByTagNameNS(W_NS, "t"))
          .map((x) => x.textContent ?? "")
          .join("");
        if (t) parts.push(t);
      }
    }
    return parts.join("");
  });
  return lines
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Extract per-slide text of a .pptx (ppt/slides/slideN.xml). */
export function pptxToText(zip: Map<string, Uint8Array>): string | null {
  const slideKeys = [...zip.keys()]
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))
    .sort((a, b) => {
      const na = parseInt(a.match(/\d+/)?.[0] ?? "0", 10);
      const nb = parseInt(b.match(/\d+/)?.[0] ?? "0", 10);
      return na - nb;
    });
  if (slideKeys.length === 0) return null;
  const decoder = new TextDecoder("utf-8");
  const slides = slideKeys.map((key, i) => {
    const doc = new DOMParser().parseFromString(
      decoder.decode(zip.get(key)!),
      "application/xml",
    );
    const texts: string[] = [];
    for (const el of Array.from(doc.getElementsByTagName("*"))) {
      if (el.localName === "t") {
        const t = el.textContent?.trim();
        if (t) texts.push(t);
      }
    }
    return `— Slide ${i + 1} —\n${texts.join(" ")}`;
  });
  return slides.join("\n\n").trim();
}

/** Strip an HTML file down to its readable text. */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const body = doc.body;
  if (!body) return "";
  return (body.innerText ?? "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Turn a supported file into plain text for the in-app reader. Returns null
 * when the type isn't supported here (or the file is corrupt).
 */
export async function officeFileToText(
  fileType: string,
  blob: Blob,
): Promise<string | null> {
  try {
    if (fileType === "text/html") return htmlToText(await blob.text());
    const isDocx =
      fileType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const isPptx =
      fileType ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    if (!isDocx && !isPptx) return null;
    const zip = await readZipEntries(await blob.arrayBuffer());
    const text = isDocx ? docxToText(zip) : pptxToText(zip);
    return text && text.trim().length > 0 ? text : null;
  } catch {
    return null;
  }
}