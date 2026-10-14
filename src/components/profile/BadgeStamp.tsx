import { BADGE_BOTTOM, BADGE_META, type BadgeKind } from "@/lib/constants";
import NexusLogo from "@/components/brand/NexusLogo";
import type { ProfileData } from "@/lib/stamps";
import type { ReactNode } from "react";

/**
 * The member's sealed badge, printed as a circle on the card's front.
 * It reads the same way as the badge word on the member's card — so a
 * "Student" card reads "STUDENT" across the top, "Lecturer" reads
 * "LECTURER", and a custom badge reads its own word.
 *
 * The bottom of the seal is fixed: KIUT · NEXUS, with the Nexus symbol
 * held in the middle.
 */

interface StampProps {
  profile: ProfileData;
  /** Hidden preview text — the label itself is the control. */
  label: ReactNode;
  className?: string;
}

export function BadgeStamp({ profile, label, className }: StampProps) {
  return (
    <button
      type="button"
      className={className ?? "lc-badge-stamp"}
      aria-label={`Badge: ${profile.badge.label}. Change badge`}
      title="Change badge"
    >
      {/* Top arched badge label, hidden from screen readers (it's decorative
          next to the live badge label that the menu trigger already carries). */}
      <span className="lc-badge-top" aria-hidden>
        {label}
      </span>

      {/* Bottom ring: KIUT · NEXUS, with the Nexus glyph held in the middle. */}
      <span className="lc-badge-bottom" aria-hidden>
        <span className="lc-badge-bottom-inner">
          <span className="lc-badge-bottom-left">KIUT</span>
          <span className="lc-badge-nexus">
            <NexusLogo variant="symbol" height={18} />
          </span>
          <span className="lc-badge-bottom-right">NEXUS</span>
        </span>
      </span>
    </button>
  );
}
