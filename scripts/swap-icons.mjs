// One-shot codemod: lucide-react -> @phosphor-icons/react across custom files.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

// lucide name -> phosphor name (Phosphor v2 naming)
const MAP = {
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  ArrowUp: "ArrowUp",
  Award: "Medal",
  Bell: "BellSimple",
  BellRing: "BellRinging",
  BookMarked: "BookmarkSimple",
  BookOpen: "BookOpen",
  BookOpenCheck: "BookOpen",
  CheckCircle2: "CheckCircle",
  ChevronDown: "CaretDown",
  ChevronLeft: "CaretLeft",
  ChevronRight: "CaretRight",
  CloudDownload: "CloudArrowDown",
  CloudUpload: "CloudArrowUp",
  Crown: "CrownSimple",
  Download: "DownloadSimple",
  DownloadCloud: "CloudArrowDown",
  ExternalLink: "ArrowSquareOut",
  Eye: "Eye",
  FileText: "FileText",
  FileUp: "FileArrowUp",
  FileWarning: "FileX",
  FileX2: "FileX",
  Feather: "Feather",
  Flame: "Fire",
  GraduationCap: "GraduationCap",
  History: "ClockCounterClockwise",
  Hourglass: "Hourglass",
  Layers: "Stack",
  Library: "Books",
  Link2: "Link",
  Loader2: "CircleNotch",
  Lock: "LockKey",
  LogOut: "SignOut",
  Mail: "EnvelopeSimple",
  Medal: "Medal",
  Palette: "Palette",
  PenLine: "PenNib",
  Pencil: "PencilSimple",
  Plus: "Plus",
  Quote: "Quotes",
  RotateCcw: "ArrowCounterClockwise",
  Save: "FloppyDisk",
  Search: "MagnifyingGlass",
  Share2: "ShareNetwork",
  ShieldCheck: "ShieldCheck",
  SlidersHorizontal: "FadersHorizontal",
  Sparkles: "Sparkle",
  SquarePen: "NotePencil",
  Star: "Star",
  Tags: "Tag",
  Trash2: "Trash",
  TrendingUp: "TrendUp",
  Trophy: "Trophy",
  User: "User",
  UserX: "UserMinus",
  Users: "Users",
  Wallet: "Wallet",
  WifiOff: "WifiSlash",
  X: "X",
  XCircle: "XCircle",
  BellSimple: "BellSimple",
  NotebookPen: "Notebook",
  Home: "House",
};

const files = execSync(
  `grep -rl 'from "lucide-react"' src/pages src/components/study src/components/layout src/components/theme src/components/BadgeChip.tsx src/components/Brand.tsx src/components/DocumentCard.tsx src/components/LogoDropdown.tsx src/components/SplashGate.tsx src/components/RequireAuth.tsx`,
  { encoding: "utf8" },
)
  .trim()
  .split("\n")
  .filter(Boolean);

for (const file of files) {
  let src = readFileSync(file, "utf8");

  // Find the lucide import block
  const importRe = /import\s*\{([^}]*)\}\s*from\s*"lucide-react";/;
  const m = src.match(importRe);
  if (!m) continue;

  const names = m[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((n) => n.replace(/\s+as\s+.*$/, ""));

  // Map names, dedupe
  const mapped = [...new Set(names.map((n) => MAP[n] ?? n))];

  const newImport = `import {\n  ${mapped.join(",\n  ")},\n} from "@phosphor-icons/react";`;
  src = src.replace(importRe, newImport);

  // Replace JSX + identifier usages (word boundaries)
  for (const [oldName, newName] of Object.entries(MAP)) {
    if (oldName === newName) continue;
    // Don't rename inside other identifiers: use word boundary
    const re = new RegExp(`\\b${oldName}\\b`, "g");
    src = src.replace(re, newName);
  }

  writeFileSync(file, src);
  console.log(`swapped: ${file} (${mapped.length} icons)`);
}
console.log("done");
