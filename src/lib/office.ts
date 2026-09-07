/**
 * Reads Word / PowerPoint / HTML files directly in the browser — no external
 * conversion service, no downloads. docx and pptx are zip archives, so we
 * parse the central directory ourselves and inflate the XML we need (the
 * platform's native DecompressionStream). Layout fidelity isn't pixel-perfect,
 * but the content — headings, numbered/bulleted lists, tables, page breaks
 * and slide text in visual reading order — comes through arranged like the
 * original document, so a converted file still *reads* like it.
 */

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";

/** A light, visible separator where the original document had a page break. */
const PAGE_BREAK = "\n\n· · · · ·\n\n";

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
 * Word stores its list definitions in word/numbering.xml: each `w:num`
 * (referenced by a paragraph's numId) points at an `w:abstractNum` whose
 * levels declare the format — decimal, letters, roman numerals or bullets.
 * Reading this map is what keeps "1. 2. 3." lists numbered after conversion.
 */
function loadNumberFormats(zip: Map<string, Uint8Array>): Map<string, string> {
  const formats = new Map<string, string>(); // "numId:ilvl" → numFmt value
  const entry = zip.get("word/numbering.xml");
  if (!entry) return formats;
  try {
    const doc = new DOMParser().parseFromString(
      new TextDecoder("utf-8").decode(entry),
      "application/xml",
    );

    // Abstract definitions: abstractNumId → { level → format }.
    const abstracts = new Map<string, Map<number, string>>();
    for (const abs of Array.from(doc.getElementsByTagNameNS(W_NS, "abstractNum"))) {
      const id = abs.getAttribute("w:abstractNumId");
      if (!id) continue;
      const lvls = new Map<number, string>();
      for (const lvl of Array.from(abs.getElementsByTagNameNS(W_NS, "lvl"))) {
        const ilvl = parseInt(lvl.getAttribute("w:ilvl") ?? "0", 10) || 0;
        const fmt = Array.from(lvl.children).find((c) => c.localName === "numFmt");
        const val = fmt?.getAttribute("w:val");
        if (val) lvls.set(ilvl, val);
      }
      abstracts.set(id, lvls);
    }

    // Concrete lists: numId → abstractNumId.
    for (const num of Array.from(doc.getElementsByTagNameNS(W_NS, "num"))) {
      const numId = num.getAttribute("w:numId");
      const absRef = Array.from(num.children).find(
        (c) => c.localName === "abstractNumId",
      )?.getAttribute("w:val");
      if (!numId || !absRef) continue;
      const lvls = abstracts.get(absRef);
      if (!lvls) continue;
      for (const [ilvl, fmt] of lvls) formats.set(`${numId}:${ilvl}`, fmt);
    }
  } catch {
    // A corrupt numbering.xml must never break the whole conversion.
  }
  return formats;
}

function toLetter(n: number, upper: boolean): string {
  let s = "";
  let v = n;
  while (v > 0) {
    const rem = (v - 1) % 26;
    s = String.fromCharCode(97 + rem) + s;
    v = Math.floor((v - 1) / 26);
  }
  return upper ? s.toUpperCase() : s || "1";
}

function toRoman(n: number, lower: boolean): string {
  if (n <= 0) return String(n);
  const table: [number, string][] = [
    [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"],
    [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
  ];
  let out = "";
  let v = n;
  for (const [val, sym] of table) {
    while (v >= val) {
      out += sym;
      v -= val;
    }
  }
  return lower ? out : out.toUpperCase();
}

/** Render a list counter in the list's declared format ("1.", "a.", "iv."). */
function formatCounter(n: number, fmt: string): string {
  switch (fmt) {
    case "lowerLetter":
      return `${toLetter(n, false)}.`;
    case "upperLetter":
      return `${toLetter(n, true)}.`;
    case "lowerRoman":
      return `${toRoman(n, false)}.`;
    case "upperRoman":
      return `${toRoman(n, true)}.`;
    case "none":
      return "";
    default:
      return `${n}.`; // decimal and everything numeric-ish
  }
}

/**
 * Concatenate the readable text of a paragraph/run subtree in document
 * order, honouring tabs, line breaks and page breaks, skipping
 * property-only and field-instruction elements so invisible markup never
 * leaks into the text — and never rendering the same text box twice.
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
        out += child.getAttribute("w:type") === "page" ? PAGE_BREAK : "\n";
        break;
      // Property containers and field plumbing carry no visible text.
      case "pPr":
      case "rPr":
      case "sectPr":
      case "delText":
      case "instrText":
      case "lastRenderedPageBreak":
        break;
      case "AlternateContent":
        // Word stores modern text boxes (mc:Choice) with a legacy copy
        // (mc:Fallback) — render one of them, never both.
        {
          const choice = Array.from(child.children).find(
            (c) => c.localName === "Choice",
          );
          const pick =
            choice ??
            Array.from(child.children).find((c) => c.localName === "Fallback");
          if (pick) out += wInline(pick);
        }
        break;
      default:
        // A paragraph nested inside a run (text-box content) keeps its own
        // line instead of mushing into the surrounding sentence.
        if (child.localName === "p") {
          const t = wInline(child).trim();
          if (t) out += `\n${t}\n`;
        } else {
          out += wInline(child);
        }
    }
  }
  return out;
}

/** Classify a paragraph: its text, heading/list kind and list position. */
function wParagraph(
  p: Element,
  numFmts: Map<string, string>,
): {
  text: string;
  heading: boolean;
  bullet: boolean;
  ordered: boolean;
  numId: string;
  ilvl: number;
} {
  const pPr = Array.from(p.children).find((c) => c.localName === "pPr");
  const style = pPr
    ? Array.from(pPr.children).find((c) => c.localName === "pStyle")
    : undefined;
  const val = style?.getAttribute("w:val") ?? "";
  const heading =
    /^Heading\d$/i.test(val) || val === "Title" || val === "Subtitle";

  const numPr = pPr
    ? Array.from(pPr.children).find((c) => c.localName === "numPr")
    : undefined;
  const numId =
    Array.from(numPr?.children ?? []).find((c) => c.localName === "numId")
      ?.getAttribute("w:val") ?? "";
  const ilvl = parseInt(
    Array.from(numPr?.children ?? []).find((c) => c.localName === "ilvl")
      ?.getAttribute("w:val") ?? "0",
    10,
  );
  const fmt = numId ? (numFmts.get(`${numId}:${ilvl}`) ?? "bullet") : "";
  const isList = !!numId && fmt !== "none";
  const bullet = isList && (fmt === "bullet" || fmt === "");
  const ordered = isList && !bullet;

  return {
    text: wInline(p),
    heading,
    bullet,
    ordered,
    numId,
    ilvl: Number.isFinite(ilvl) ? Math.max(0, ilvl) : 0,
  };
}

/** Render a table as aligned rows: cell | cell | cell (with a blank line). */
function wTable(tbl: Element): string {
  const rows: string[] = [];
  for (const tr of Array.from(tbl.children).filter((c) => c.localName === "tr")) {
    const cells = Array.from(tr.children)
      .filter((c) => c.localName === "tc")
      .map((tc) => {
        // Direct paragraphs and nested tables each keep their own line —
        // a cell holding "Q3 (5 marks)\na) 12  b) 24" must not mush into
        // one run-on line.
        const blocks = Array.from(tc.children).flatMap((child) => {
          if (child.localName === "p") {
            const t = wInline(child).trim().replace(/\n+/g, "\n");
            return t ? [t] : [];
          }
          if (child.localName === "tbl") {
            const t = wTable(child).trim();
            return t ? [t] : [];
          }
          return [];
        });
        // Content controls wrap their paragraphs — fall back to every
        // paragraph in the cell when direct children yield nothing.
        if (blocks.length === 0) {
          for (const p of Array.from(tc.getElementsByTagNameNS(W_NS, "p"))) {
            const t = wInline(p).trim().replace(/\n+/g, "\n");
            if (t) blocks.push(t);
          }
        }
        return blocks.join("\n");
      });
    if (cells.some((c) => c.length > 0)) rows.push(cells.join("  |  "));
  }
  return rows.join("\n");
}

/** Walk the document body in order: paragraphs, tables, content controls. */
function wBodyText(body: Element, numFmts: Map<string, string>): string {
  const out: string[] = [];
  // Running list counters, keyed "numId:ilvl" — deeper levels reset when a
  // shallower item appears, exactly like Word restarts sub-lists.
  const counters = new Map<string, number>();

  const walk = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      switch (child.localName) {
        case "p": {
          const { text, heading, bullet, ordered, numId, ilvl } = wParagraph(
            child,
            numFmts,
          );
          const t = text.trim();
          if (!t) {
            out.push(""); // keep paragraph spacing
            break;
          }
          if (bullet) {
            out.push(`${"  ".repeat(ilvl)}• ${t}`);
          } else if (ordered) {
            const key = `${numId}:${ilvl}`;
            for (const k of [...counters.keys()]) {
              const lvl = parseInt(k.split(":")[1] ?? "0", 10);
              if (lvl > ilvl) counters.delete(k);
            }
            const n = (counters.get(key) ?? 0) + 1;
            counters.set(key, n);
            const marker = formatCounter(n, numFmts.get(key) ?? "decimal");
            out.push(`${"  ".repeat(ilvl)}${marker ? `${marker} ` : ""}${t}`);
          } else {
            // Headings get a trailing blank line so sections separate
            // visually, exactly like the original document's spacing.
            out.push(heading ? `${t}\n` : t);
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
        case "AlternateContent": {
          // Figures/text boxes at body level: keep the modern copy only.
          const choice = Array.from(child.children).find(
            (c) => c.localName === "Choice",
          );
          const pick =
            choice ??
            Array.from(child.children).find((c) => c.localName === "Fallback");
          if (pick) walk(pick);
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
  const text = wBodyText(body, loadNumberFormats(zip));
  return text.length > 0 ? text : null;
}

/* ============================== .pptx ============================== */

interface SlideBlock {
  y: number;
  x: number;
  text: string;
}

/** Maps a point from a shape's coordinate space onto the slide's. */
type PointTransform = (x: number, y: number) => { x: number; y: number };

const IDENTITY: PointTransform = (x, y) => ({ x, y });

/**
 * Compose a group's child→slide mapping with its parent's mapping.
 *
 * A `grpSp` places its children through its own `a:xfrm`: the group sits at
 * `off`/`ext` on the slide, while its children live in the `chOff`/`chExt`
 * child space. Without this mapping, a grouped title + bullets block is read
 * at its *inner* coordinates and lands out of order in the converted deck —
 * grouping is exactly how lecturers lay out slides, so this is what keeps a
 * grouped deck reading in the same arrangement it was projected in.
 */
function groupTransform(grp: Element, parent: PointTransform): PointTransform {
  const xfrm = Array.from(grp.children)
    .find((c) => c.localName === "grpSpPr")
    ?.getElementsByTagNameNS(A_NS, "xfrm")[0];
  if (!xfrm) return parent;
  const off = xfrm.getElementsByTagNameNS(A_NS, "off")[0];
  const ext = xfrm.getElementsByTagNameNS(A_NS, "ext")[0];
  const chOff = xfrm.getElementsByTagNameNS(A_NS, "chOff")[0];
  const chExt = xfrm.getElementsByTagNameNS(A_NS, "chExt")[0];
  if (!off || !ext || !chOff || !chExt) return parent;
  const gx = parseFloat(off.getAttribute("x") ?? "0") || 0;
  const gy = parseFloat(off.getAttribute("y") ?? "0") || 0;
  const cx = parseFloat(ext.getAttribute("cx") ?? "0") || 0;
  const cy = parseFloat(ext.getAttribute("cy") ?? "0") || 0;
  const cox = parseFloat(chOff.getAttribute("x") ?? "0") || 0;
  const coy = parseFloat(chOff.getAttribute("y") ?? "0") || 0;
  const ccx = parseFloat(chExt.getAttribute("cx") ?? "0") || 0;
  const ccy = parseFloat(chExt.getAttribute("cy") ?? "0") || 0;
  const sx = ccx !== 0 ? cx / ccx : 1;
  const sy = ccy !== 0 ? cy / ccy : 1;
  return (x, y) => parent(gx + (x - cox) * sx, gy + (y - coy) * sy);
}

/** Read a shape's position from its `a:xfrm/a:off`, in its local space. */
function shapeOffset(el: Element): { x: number; y: number } {
  const off = el.getElementsByTagNameNS(A_NS, "off")[0];
  if (!off) return { x: 0, y: 0 };
  return {
    x: parseFloat(off.getAttribute("x") ?? "0") || 0,
    y: parseFloat(off.getAttribute("y") ?? "0") || 0,
  };
}

/** Pull "a:r → a:t" text of one paragraph, skipping slide-number fields. */
function pptxParagraphText(p: Element): string {
  const parts: string[] = [];
  for (const node of Array.from(p.children)) {
    if (node.localName === "r") {
      const t = node.getElementsByTagNameNS(A_NS, "t")[0];
      parts.push(t?.textContent ?? "");
    }
    // a:br stays as a space; a:fld (slide numbers) is deliberately skipped.
  }
  return parts.join("").replace(/\s+/g, " ").trim();
}

/** Table inside a graphicFrame → aligned "cell | cell" rows. */
function pptxTableText(tbl: Element): string {
  const rows: string[] = [];
  for (const tr of Array.from(tbl.getElementsByTagNameNS(A_NS, "tr"))) {
    const cells = Array.from(tr.getElementsByTagNameNS(A_NS, "tc"))
      .map((tc) =>
        Array.from(tc.getElementsByTagNameNS(A_NS, "p"))
          .map((p) => pptxParagraphText(p))
          .filter(Boolean)
          .join(" "),
      )
      .map((c) => c.replace(/\n+/g, " "));
    if (cells.some((c) => c.length > 0)) rows.push(cells.join("  |  "));
  }
  return rows.join("\n");
}

/**
 * Collect the text blocks of a shape tree with their on-slide position.
 * `toSlide` translates the current coordinate space (a group's child space)
 * onto the slide, so nested shapes sort in with everything else exactly
 * where they sit visually.
 */
function collectSlideBlocks(
  parent: Element,
  blocks: SlideBlock[],
  toSlide: PointTransform = IDENTITY,
): void {
  for (const child of Array.from(parent.children)) {
    switch (child.localName) {
      case "sp": {
        const pos = toSlide(shapeOffset(child).x, shapeOffset(child).y);
        const lines = Array.from(child.getElementsByTagNameNS(A_NS, "p"))
          .map((p) => pptxParagraphText(p))
          .filter(Boolean);
        if (lines.length > 0) {
          blocks.push({ y: pos.y, x: pos.x, text: lines.join("\n") });
        }
        break;
      }
      case "graphicFrame": {
        const pos = toSlide(shapeOffset(child).x, shapeOffset(child).y);
        const tbl = child.getElementsByTagNameNS(A_NS, "tbl")[0];
        const text = tbl ? pptxTableText(tbl) : "";
        if (text) blocks.push({ y: pos.y, x: pos.x, text });
        break;
      }
      case "grpSp": {
        // Grouped shapes live in the group's child coordinate space — map
        // them onto the slide before sorting them in with the rest.
        collectSlideBlocks(child, blocks, groupTransform(child, toSlide));
        break;
      }
      default:
        break;
    }
  }
}

/**
 * Extract the per-slide text of a .pptx. Blocks are ordered by their
 * position on the slide (top → bottom, left → right) instead of the file's
 * authoring order, with grouped shapes mapped through their group's
 * transform, so a converted deck reads in the same arrangement the lecturer
 * projected.
 */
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
    const blocks: SlideBlock[] = [];
    collectSlideBlocks(doc.documentElement, blocks);
    blocks.sort((a, b) => a.y - b.y || a.x - b.x);
    const body = blocks.map((b) => b.text).join("\n");
    return `— Slide ${i + 1} —\n${body}`;
  });
  return slides.join("\n\n").trim();
}

/* =============================== HTML =============================== */

const BLOCK_TAGS = new Set([
  "p", "div", "section", "article", "header", "footer", "main", "aside",
  "nav", "blockquote", "hgroup", "figure", "figcaption", "form", "fieldset",
  "address", "dl", "dt", "dd",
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
        // Preformatted blocks keep their exact line arrangement.
        if (tag === "pre") {
          const t = (el.textContent ?? "").replace(/\n+$/, "");
          if (t.trim()) out += `\n${t}\n`;
          continue;
        }
        // Lists keep their markers; ordered lists keep their numbers.
        if (tag === "ul" || tag === "ol") {
          let i = 0;
          for (const li of Array.from(el.children)) {
            if (li.tagName.toLowerCase() !== "li") continue;
            const inner = walk(li).trim();
            if (!inner) continue;
            const marker = tag === "ol" ? `${++i}. ` : "• ";
            out += `\n${marker}${inner.replace(/\n/g, "\n  ")}`;
          }
          out += "\n";
          continue;
        }
        // Tables keep their rows and columns.
        if (tag === "table") {
          const rows: string[] = [];
          for (const tr of Array.from(el.querySelectorAll("tr"))) {
            const cells = Array.from(tr.children)
              .filter((c) => ["td", "th"].includes(c.tagName.toLowerCase()))
              .map((c) => walk(c).trim().replace(/\n+/g, " "))
              .filter((c) => c.length > 0);
            if (cells.length > 0) rows.push(cells.join("  |  "));
          }
          if (rows.length > 0) out += `\n${rows.join("\n")}\n`;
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
