/**
 * Lucide runtime shim — build-memory fix.
 *
 * The `lucide-react` barrel statically re-exports ~1,900 icon modules, which
 * forced Rollup to parse all of them (the production build was OOM-killed).
 * vite.config.ts aliases the exact specifier "lucide-react" to this module, so
 * the runtime graph only includes the icons actually used. Deep
 * `lucide-react/dist/...` imports are NOT aliased (exact-match regex), so the
 * individual icon files resolve normally.
 *
 * TypeScript is unaffected: it keeps resolving `lucide-react` to the real
 * package types (see src/types/lucide-deep.d.ts for the deep-path types used
 * by this file's imports).
 *
 * The odd alias names (CheckIcon, Loader2Icon, …) are lucide's own deprecated
 * re-export spellings kept for compatibility with existing call sites.
 */

export { default as AlignLeft } from "lucide-react/dist/esm/icons/align-left.js";
export { default as AlertTriangle } from "lucide-react/dist/esm/icons/triangle-alert.js";
export { default as ArrowLeft } from "lucide-react/dist/esm/icons/arrow-left.js";
export { default as ArrowRight } from "lucide-react/dist/esm/icons/arrow-right.js";
export { default as BookOpen } from "lucide-react/dist/esm/icons/book-open.js";
export { default as CheckCircle2 } from "lucide-react/dist/esm/icons/circle-check-big.js";
export { default as CheckIcon } from "lucide-react/dist/esm/icons/check.js";
export {
  default as ChevronDown,
  default as ChevronDownIcon,
} from "lucide-react/dist/esm/icons/chevron-down.js";
export { default as ChevronLeftIcon } from "lucide-react/dist/esm/icons/chevron-left.js";
export {
  default as ChevronRight,
  default as ChevronRightIcon,
} from "lucide-react/dist/esm/icons/chevron-right.js";
export { default as ChevronUpIcon } from "lucide-react/dist/esm/icons/chevron-up.js";
export { default as CircleCheckIcon } from "lucide-react/dist/esm/icons/circle-check.js";
export { default as CircleIcon } from "lucide-react/dist/esm/icons/circle.js";
export { default as Crown } from "lucide-react/dist/esm/icons/crown.js";
export { default as ExternalLink } from "lucide-react/dist/esm/icons/external-link.js";
export { default as FileText } from "lucide-react/dist/esm/icons/file-text.js";
export { default as GraduationCap } from "lucide-react/dist/esm/icons/graduation-cap.js";
export { default as GripVerticalIcon } from "lucide-react/dist/esm/icons/grip-vertical.js";
export { default as InfoIcon } from "lucide-react/dist/esm/icons/info.js";
export { default as ListChecks } from "lucide-react/dist/esm/icons/list-checks.js";
export { default as Loader2Icon } from "lucide-react/dist/esm/icons/loader-circle.js";
export { default as MinusIcon } from "lucide-react/dist/esm/icons/minus.js";
export {
  default as MoreHorizontal,
  default as MoreHorizontalIcon,
} from "lucide-react/dist/esm/icons/ellipsis.js";
export { default as MousePointer } from "lucide-react/dist/esm/icons/mouse-pointer.js";
export { default as NotebookPen } from "lucide-react/dist/esm/icons/notebook-pen.js";
export { default as OctagonXIcon } from "lucide-react/dist/esm/icons/octagon-x.js";
export { default as PanelLeftIcon } from "lucide-react/dist/esm/icons/panel-left.js";
export { default as SearchIcon } from "lucide-react/dist/esm/icons/search.js";
export { default as ShieldCheck } from "lucide-react/dist/esm/icons/shield-check.js";
export { default as Sparkles } from "lucide-react/dist/esm/icons/sparkles.js";
export { default as SquarePen } from "lucide-react/dist/esm/icons/square-pen.js";
export { default as Star } from "lucide-react/dist/esm/icons/star.js";
export { default as TriangleAlertIcon } from "lucide-react/dist/esm/icons/triangle-alert.js";
export { default as Users } from "lucide-react/dist/esm/icons/users.js";
export { default as XIcon } from "lucide-react/dist/esm/icons/x.js";
