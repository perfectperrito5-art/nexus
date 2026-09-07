/**
 * Reads Word / PowerPoint / HTML files directly in the browser — no external
 * conversion service, no downloads. docx and pptx are zip archives, so we
 * parse the central directory ourselves and inflate the XML we need (the
 * platform's native DecompressionStream). Layout fidelity isn't pixel-perfect,
 * but the content — headings, lists, tables and slide lines included — comes
 * through in reading order, so a converted file still *reads* like the
 * original document.
 */

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";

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

/* ============================== .docx ============================== */

/**
 * Concatenate the readable text of a paragraph/run subtree in document
 * order, honouring tabs and line breaks, and skipping property-only and
 * field-instruction elements so invisible markup never leaks into the text.
 */
function wInline(el: Element): string {
  let out = "";
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3) {
      out += node.textContent ?? "";
      continue;
    }
    if (node.nodeType !== 1) continue;
    const child = node as Element;
    switch (child.localName) {
      case "t":
        out += child.textContent ?? "";
        break;
      case "tab":
        out += "\t";
        break;
      case "br":
      case "cr":
        out += "\n";
        break;
      // Property containers and field plumbing carry no visible text.
      case "pPr":
      case "rPr":
      case "sectPr":
      case "delText":
      case "instrText":
        break;
      default:
        // Runs, hyperlinks, smart tags, field results… keep walking.
        out += wInline(child);
    }
  }
  return out;
}

/** Classify a paragraph: its text, whether it's a heading / list item. */
function wParagraph(p: Element): { text: string; heading: boolean; bullet: boolean } {
  const pPr = Array.from(p.children).find((c) => c.localName === "pPr");
  const style = pPr
    ? Array.from(pPr.children).find((c) => c.localName === "pStyle")
    : undefined;
  const val = style?.getAttribute("w:val") ?? "";
  const heading =
    /^Heading\d$/i.test(val) || val === "Title" || val === "Subtitle";
  const bullet =
    !!pPr && Array.from(pPr.children).some((c) => c.localName === "numPr");
  return { text: wInline(p), heading, bullet };
}

/** Render a table as aligned rows: cell | cell | cell (with a blank line). */
function wTable(tbl: Element): string {
  const rows: string[] = [];
  for (const tr of Array.from(tbl.children).filter((c) => c.localName === "tr")) {
    const cells = Array.from(tr.children)
      .filter((c) => c.localName === "tc")
      .map((tc) =>
        Array.from(tc.getElementsByTagNameNS(W_NS, "p"))
          .map((p) => wInline(p).trim())
          .filter(Boolean)
          .join(" "),
      );
    if (cells.some((c) => c.length > 0)) rows.push(cells.join("  |  "));
  }
  return rows.join("\n");
}

/** Walk the document body in order: paragraphs, tables, content controls. */
function wBodyText(body: Element): string {
  const out: string[] = [];
  const walk = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      switch (child.localName) {
        case "p": {
          const { text, heading, bullet } = wParagraph(child);
          const t = text.trim();
          if (!t) {
            out.push(""); // keep paragraph spacing
          } else {
            const line = bullet ? `• ${t}` : t;
            // Headings get a trailing blank line so sections separate
            // visually, exactly like the original document's spacing.
            out.push(heading ? `${line}\n` : line);
          }
          break;
        }
        case "tbl": {
          const t = wTable(child);
          if (t) out.push(`${t}\n`);
          break;
        }
        case "sdt": {
          // Content controls (common in templates) wrap more paragraphs.
          const content = Array.from(child.children).find(
            (c) => c.localName === "sdtContent",
          );
          if (content) walk(content);
          break;
        }
        default:
          break;
      }
    }
  };
  walk(body);
  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Extract the body text of a .docx (word/document.xml). */
export function docxToText(zip: Map<string, Uint8Array>): string | null {
  const entry = zip.get("word/document.xml");
  if (!entry) return null;
  const doc = new DOMParser().parseFromString(
    new TextDecoder("utf-8").decode(entry),
    "application/xml",
  );
  const body = doc.getElementsByTagNameNS(W_NS, "body")[0];
  if (!body) return null;
  const text = wBodyText(body);
  return text.length > 0 ? text : null;
}

/* ============================== .pptx ============================== */

/** Extract the per-slide text of a .pptx, one line per paragraph. */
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
    // Each a:p is one paragraph on the slide (a bullet line, a caption…);
    // keeping them as separate lines preserves the slide's arrangement
    // instead of mushing everything into one run-on line.
    const lines: string[] = [];
    for (const p of Array.from(doc.getElementsByTagNameNS(A_NS, "p"))) {
      const parts: string[] = [];
      for (const t of Array.from(p.getElementsByTagNameNS(A_NS, "t"))) {
        parts.push(t.textContent ?? "");
      }
      const line = parts.join("").replace(/\s+/g, " ").trim();
      if (line) lines.push(line);
    }
    return `— Slide ${i + 1} —\n${lines.join("\n")}`;
  });
  return slides.join("\n\n").trim();
}

/* =============================== HTML =============================== */

const BLOCK_TAGS = new Set([
  "p", "div", "section", "article", "header", "footer", "main", "aside",
  "nav", "blockquote", "pre", "ul", "ol", "li", "table", "tr", "hgroup",
  "figure", "figcaption", "form", "fieldset", "address", "dl", "dt", "dd",
]);
const HEADING_TAGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

/** Strip an HTML file down to readable text, preserving block structure. */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,style,noscript,template,head").forEach((el) => el.remove());
  const walk = (node: Node): string => {
    let out = "";
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) {
        out += (child.textContent ?? "").replace(/\s+/g, " ");
      } else if (child.nodeType === 1) {
        const el = child as Element;
        const tag = el.tagName.toLowerCase();
        if (tag === "br") {
          out += "\n";
          continue;
        }
        if (tag === "hr") {
          out += "\n\n";
          continue;
        }
        const inner = walk(el);
        if (HEADING_TAGS.has(tag)) {
          const t = inner.trim();
          if (t) out += `\n${t}\n\n`;
        } else if (BLOCK_TAGS.has(tag)) {
          const t = inner.trim();
          if (t) out += `\n${t}\n`;
        } else {
          out += inner;
        }
      }
    }
    return out;
  };
  const root = doc.body ?? doc.documentElement;
  return (root ? walk(root) : "")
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