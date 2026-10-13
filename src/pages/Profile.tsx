import { useAuth } from "@/hooks/use-auth";
import { useNavigate } from "react-router";
import { api } from "@/convex/_generated/api";
import { useMutation, useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { BellRinging } from "@phosphor-icons/react/dist/csr/BellRinging";
import { Palette } from "@phosphor-icons/react/dist/csr/Palette";
import { XCircle } from "@phosphor-icons/react/dist/csr/XCircle";
import { STAMP_ACTIVITIES } from "@/lib/activities";
import { api as bx } from "@/convex/_generated/api";
import type { CSSProperties } from "react";
import { toast } from "sonner";
import { IdentificationBadge } from "@phosphor-icons/react/dist/csr/IdentificationBadge";
/**
 * The profile page is the member's library card:
 *   front  → identity (edits inline, auto-saves)
 *   back   → the stamp card (circular `day mon` stamps + the badge chips row)
 *
 * Activity types come from one registry (`@/lib/activities`); add a new one
 * there and it immediately appears on the front, the back grid and the badge
 * builder. No numbers, no explanations are ever written onto the card — what
 * you see IS the progress.
 */
export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const sheet = useQuery(bx.badges.myStampSheet);
  const saveProfile = useMutation(bx.users.updateProfile);
  const togglePush = useMutation(bx.pushSubscriptions.subscribe);

  const [flipped, setFlipped] = useState(false);
  const [theme, setTheme] = useState("paper");
  const [soundOn, setSoundOn] = useState(true);
  const [switched, setSwitched] = useState(false);
  const [notifyOn, setNotifyOn] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  const cards = sheet?.cards ?? [];
  const tally = sheet?.tally ?? [];
  const handAwards = useQuery(bx.badges.myBadges);
  const handAwardsList = handAwards ?? [];

  type BadgeSlot = {
    badge: { _id: string; name: string; emoji: string; color: string; createdAt: number };
    goal: number;
    count: number;
    earned: boolean;
    handAwarded: boolean;
  };

  // Every created badge the member has touched: the auto-progress cards from
  // myStampSheet plus every hand-awarded badge from myBadges. Earned badges keep
  // their colour permanently; everything else is drawn in grey, and the grey is
  // what perishes as progress fills toward the goal.
  const allBadges = useMemo(() => {
    const seen = new Set<string>();
    const slots: BadgeSlot[] = [];
    const add = (slot: BadgeSlot) => {
      if (seen.has(slot.badge._id)) return;
      seen.add(slot.badge._id);
      slots.push(slot);
    };
    for (const card of cards) {
      add({ ...card, handAwarded: false });
    }
    for (const hand of handAwardsList) {
      add({
        badge: hand.badge,
        goal: 1,
        count: 1,
        earned: true,
        handAwarded: true,
      });
    }
    return slots.sort((a, b) => (a.badge?.createdAt ?? 0) - (b.badge?.createdAt ?? 0));
  }, [cards, handAwardsList]);
  const isOffline =
    typeof navigator !== "undefined" &&
    navigator.onLine === false;

  const saveInline = async (field: string, value: string) => {
    if (!user?._id) return;
    try {
      await saveProfile({
        name: field === "name" ? value : user.name ?? undefined,
        course: field === "course" ? value : user.course ?? undefined,
        regNumber: field === "regNumber" ? value : user.regNumber ?? undefined,
        yearOfStudy: field === "yearOfStudy" ? value : user.yearOfStudy ?? undefined,
        customBadge: field === "customBadge" ? value : (user.badge === "custom" ? user.customBadge : undefined),
      });
      toast("Saved", { duration: 900 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Save when online";
      toast(msg, { duration: 2200, className: "text-destructive" });
    }
  };

  return (
    <div className="nx-card-lab">
      <header className="top">
        <p className="sc">Nexus · Profile page</p>
        <h1>Your library card</h1>
      </header>

      <main className="stage">
        {/* ============================ FRONT (identity) ============================ */}
        <figure className="slot">
          <figcaption>
            <b>Paper</b>
            <span>Library card</span>
          </figcaption>
          <div
            className="phone"
            data-theme="paper"
            data-flipped="0"
            data-key="front"
          >
            <div className="app">
              <div className="bar">
                <div className="brand">
                  <i className="sym" />
                  <b>Nexus</b>
                </div>
                <div className="bar-ic">
                  <BellRinging className="i" />
                  <Palette className="i" />
                </div>
              </div>
              <div className="body">
                <p className="script">Your library card</p>

                <div className="card">
                  <div className="cardin">
                    <section className="face front" aria-label="Identity">
                      <div className="ch">
                        <i className="sym" />
                        <span>KIUT Study Hub · Library card</span>
                      </div>

                      <input
                        className="nm"
                        value={user?.name ?? ""}
                        placeholder="Your full name"
                        aria-label="Full name"
                        maxLength={30}
                        onChange={(e) =>
                          saveInline("name", e.target.value.trim().slice(0, 30))
                        }
                      />

                      <div className="meta">
                        <span className="sel">
                          <span className="v" />
                          <select
                            aria-label="Programme"
                            value={user?.course ?? ""}
                            onChange={(e) =>
                              saveInline(
                                "course",
                                e.target.value.trim().slice(0, 60),
                              )
                            }
                          >
                            <option value="">Programme</option>
                            {STAMP_ACTIVITIES.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.label}
                              </option>
                            ))}
                          </select>
                        </span>
                        <span className="dot">·</span>
                        <span className="sel">
                          <span className="v" />
                          <select
                            aria-label="Year of study"
                            value={user?.yearOfStudy ?? ""}
                            onChange={(e) =>
                              saveInline(
                                "yearOfStudy",
                                e.target.value.trim().slice(0, 12),
                              )
                            }
                          >
                            <option value="">Year</option>
                            {Array.from({ length: 6 }).map((_, i) => (
                              <option key={i} value={`Year ${i}`}>
                                Year {i}
                              </option>
                            ))}
                          </select>
                        </span>
                      </div>

                      <div className="regl">Registration no.</div>
                      <input
                        className="rg"
                        value={user?.regNumber ?? ""}
                        placeholder="KIUT/CS/2023/1234"
                        aria-label="Registration number"
                        maxLength={40}
                        onChange={(e) =>
                          saveInline(
                            "regNumber",
                            e.target.value.trim().slice(0, 40),
                          )
                        }
                      />

                      <div className="rstamp" aria-label="Identity word">
                        <input
                          className="identity-word"
                          value={
                            user?.badge === "custom" && user?.customBadge
                              ? user.customBadge
                              : (user?.name ?? "")
                          }
                          placeholder="Your identity word"
                          aria-label="Identity word"
                          maxLength={16}
                          onChange={(e) =>
                            saveInline(
                              "customBadge",
                              e.target.value.trim().slice(0, 16),
                            )
                          }
                        />
                        <small>KIUT · Nexus</small>
                      </div>
                    </section>
                  </div>
                </div>

                <Prefs
                  soundOn={soundOn}
                  setSoundOn={setSoundOn}
                  notifyOn={notifyOn}
                  setNotifyOn={setNotifyOn}
                />

                <Account
                  confirmOpen={confirmOpen}
                  setConfirmOpen={setConfirmOpen}
                  confirmText={confirmText}
                  setConfirmText={setConfirmText}
                  isOffline={isOffline}
                  onSignOut={() => {
                    toast("Signed out in the mockup", { duration: 1200 });
                    navigate("/");
                  }}
                />
              </div>
              <BottomNav on="Profile" />
            </div>
          </div>
        </figure>

        {/* ============================ BACK (stamps) ============================ */}
        <figure className="slot">
          <figcaption>
            <b>Stamps</b>
            <span>Date stamped</span>
          </figcaption>
          <div
            className="phone"
            data-theme="neon"
            data-flipped="1"
            data-key="back"
          >
            <div className="app">
              <div className="bar">
                <div className="brand">
                  <i className="sym" />
                  <b>Nexus</b>
                </div>
                <div className="bar-ic">
                  <BellRinging className="i" />
                  <Palette className="i" />
                </div>
              </div>
              <div className="body">
                <p className="script">Your stamps</p>

                <div className="card">
                  <div className="cardin">
                    <section
                      className="face back"
                      aria-label="Stamps"
                      aria-hidden={flipped ? "false" : "true"}
                    >
                      {/* ---- circular stamp grid (day mon) ---- */}
                      <div className="grid">
                        {STAMP_ACTIVITIES.map((activity) => (
                          <div
                            key={activity.id}
                            className="ds"
                            style={
                              { ["--r"]: `${5 * ((activity.id.length - 4) % 3 - 1)}deg` } as
                              CSSProperties
                            }
                          >
                            <i>
                              <small>{activity.id.slice(0, 3).toUpperCase()}</small>
                              <b>
                                {cards.some((c) => c.activity === activity.id)
                                  ? (cards.find((c) => c.activity === activity.id)
                                      ?.count ?? 0)
                                  : 0}
                              </b>
                            </i>
                          </div>
                        ))}
                        {Array.from({ length: 12 }).map((_, i) => (
                          <div key={`empty-${i}`} className="ds" />
                        ))}
                      </div>

                      {/* ---- badge chips (the badge spot) ---- */}
                      <div
                        className="bchip-row"
                        role="feed"
                        aria-label="Badge row — swipe or scroll to see created badges"
                      >
                        {allBadges.map(({ badge, goal, count, earned, handAwarded }) => {
                          const progress = Math.min(count, goal) / Math.max(goal, 1);
                          const isEarned = earned || handAwarded;
                          return (
                            <button
                              key={badge._id}
                              type="button"
                              className={`bchip ${isEarned ? "unlocked" : "pending"}`}
                              style={
                                !isEarned
                                  ? { "--p": `${progress * 100}%` } as CSSProperties
                                  : undefined
                              }
                              aria-label=
                                {isEarned
                                  ? `${badge.name} — earned`
                                  : `${badge.name} — ${Math.min(count, goal)} of ${goal} progress`}
                            >
                              <span
                                className="bchip-emoji"
                                style={
                                  isEarned
                                    ? { background: badge.color, color: "#0f1608" }
                                    : undefined
                                }
                              >
                                {badge.emoji ?? "🎖️"}
                              </span>
                              <span
                                className="bchip-cap"
                                style={
                                  isEarned
                                    ? { color: badge.color }
                                    : {
                                        maxWidth: "150px",
                                        opacity: 0.6,
                                        color: "var(--muted-foreground)",
                                      }
                                }
                              >
                                {isEarned ? badge.name : `${badge.name} · ${Math.min(count, goal)}/${goal}`}
                              </span>
                            </button>
                          );
                        })}
                        {allBadges.length === 0 && (
                          <div className="bchip empty">
                            <span className="bchip-emoji" />
                            <span className="bchip-cap">No badge yet</span>
                          </div>
                        )}
                      </div>                    </section>
                  </div>
                </div>

                <Prefs
                  soundOn={soundOn}
                  setSoundOn={setSoundOn}
                  notifyOn={notifyOn}
                  setNotifyOn={setNotifyOn}
                />

                <Account
                  confirmOpen={confirmOpen}
                  setConfirmOpen={setConfirmOpen}
                  confirmText={confirmText}
                  setConfirmText={setConfirmText}
                  isOffline={isOffline}
                  onSignOut={() => {
                    toast("Signed out in the mockup", { duration: 1200 });
                    navigate("/");
                  }}
                />
              </div>
              <BottomNav on="Profile" />
            </div>
          </div>
        </figure>
      </main>
    </div>
  );
}

/* ============================== helper ============================== */
function Prefs({
  soundOn,
  setSoundOn,
  notifyOn,
  setNotifyOn,
}: {
  soundOn: boolean;
  setSoundOn: (v: boolean) => void;
  notifyOn: boolean;
  setNotifyOn: (v: boolean) => void;
}) {
  const themes: { id: string; label: string; cls: string }[] = [
    { id: "paper", label: "Paper", cls: "p" },
    { id: "golden", label: "Golden", cls: "g" },
    { id: "neon", label: "Neon", cls: "n" },
    { id: "kiut", label: "KIUT", cls: "k" },
  ];
  const [theme, setTheme] = useState("paper");
  return (
    <div className="prefs">
      <p className="script" style={{ marginBottom: 6 }}>
        Make it yours
      </p>
      <div className="row">
        <div>
          <b>Sound on new notifications</b>
          <small>Soft chime or pop.</small>
        </div>
        <button
          className="tg"
          role="switch"
          aria-checked={soundOn}
          aria-label="Notification sound"
          onClick={() => setSoundOn(!soundOn)}
        />
      </div>
      <div className="row">
        <div>
          <b>Allow notifications</b>
          <small>Banners appear outside the app, like other apps do.</small>
        </div>
        <button
          className="tg"
          role="switch"
          aria-checked={notifyOn}
          aria-label="Device notifications"
          disabled={!navigator.onLine}
          onClick={() => setNotifyOn(!notifyOn)}
        />
      </div>
      <div className="row">
        <div>
          <b>Theme</b>
        </div>
        <div className="sw" role="group" aria-label="Notebook theme">
          {themes.map((t) => (
            <button
              key={t.id}
              type="button"
              className={t.cls}
              aria-label={t.label}
              aria-pressed={t.id === theme}
              onClick={() => setTheme(t.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================== helper ============================== */
function Account({
  confirmOpen,
  setConfirmOpen,
  confirmText,
  setConfirmText,
  isOffline,
  onSignOut,
}: {
  confirmOpen: boolean;
  setConfirmOpen: (v: boolean) => void;
  confirmText: string;
  setConfirmText: (v: string) => void;
  isOffline: boolean;
  onSignOut: () => void;
}) {
  return (
    <div className="acct">
      <button className="txt out" type="button" onClick={onSignOut}>
        Sign out
      </button>
      <button
        className="txt del"
        type="button"
        aria-expanded={confirmOpen}
        onClick={() => setConfirmOpen(!confirmOpen)}
      >
        Delete account
      </button>
      {confirmOpen ? (
        <div className="confirm open">
          This permanently removes your account, saved library, notes and
          payment history. Your uploads stay in the hub as “Former member”.
          <input
            type="text"
            placeholder="Type DELETE"
            aria-label="Type DELETE to confirm"
            autoComplete="off"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
          />
          <button
            type="button"
            disabled={confirmText.trim() !== "DELETE"}
            onClick={() => {
              toast("Mockup only. Nothing deleted", { duration: 1200 });
              setConfirmOpen(false);
              setConfirmText("");
            }}
          >
            Delete my account
          </button>
        </div>
      ) : null}
    </div>
  );
}

/* ============================== helper ============================== */
function BottomNav({ on }: { on: string }) {
  const items = [
    { label: "Home", Icon: IdentificationBadge },
    { label: "Search", Icon: BellRinging },
    { label: "Upload", Icon: Palette },
    { label: "Library", Icon: IdentificationBadge },
    { label: "Profile", Icon: IdentificationBadge },
  ];
  return (
    <nav className="nav" aria-label="Main">
      {items.map(({ label, Icon }) => (
        <div key={label} className={label === on ? "on" : undefined}>
          <Icon className="i" />
          {label}
        </div>
      ))}
    </nav>
  );
}
