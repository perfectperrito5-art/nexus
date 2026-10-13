import { useAuth } from "@/hooks/use-auth";
import { api } from "@/convex/_generated/api";
import { useQuery } from "convex/react";
import { useState, type CSSProperties } from "react";
import { BellRinging } from "@phosphor-icons/react/dist/csr/BellRinging";
import { Palette } from "@phosphor-icons/react/dist/csr/Palette";
import { House } from "@phosphor-icons/react/dist/csr/House";
import { MagnifyingGlass } from "@phosphor-icons/react/dist/csr/MagnifyingGlass";
import { UploadSimple } from "@phosphor-icons/react/dist/csr/UploadSimple";
import { BookmarkSimple } from "@phosphor-icons/react/dist/csr/BookmarkSimple";
import { IdentificationBadge } from "@phosphor-icons/react/dist/csr/IdentificationBadge";
import { toast } from "sonner";
import { useNavigate } from "react-router";

/**
 * The profile page is the member's library card.
 *
 * Front: identity — name, programme, year, registration number, badge stamp.
 * Back: the stamp card. Each achievement badge the admin designs around an
 * activity (uploads ×20, question banks ×3, …) fills this card with one stamp
 * per qualifying action and reads progress as `N / goal`.
 * Below the card: a live tally of every activity type (uploads, approved,
 * question banks, saved…), so progress is legible even before a badge exists.
 *
 * Activity types come from one registry (`@/lib/activities`), so new natures
 * can be added without touching this page.
 */
export default function Profile() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const sheet = useQuery(api.badges.myStampSheet);

  // "New" is a preview of an empty card; "active" shows the member's real data.
  const [preview, setPreview] = useState<"active" | "new">("active");
  const [flipped, setFlipped] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [notifyOn, setNotifyOn] = useState(false);
  const [theme, setTheme] = useState("paper");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  const isActive = preview === "active";
  const cards = sheet?.cards ?? [];
  const tally = sheet?.tally ?? [];
  // The badge being tracked on the card: the first one still in progress,
  // otherwise the first automatic badge the admin designed.
  const featured = cards.find((c) => !c.earned) ?? cards[0];
  const goal = isActive ? (featured?.goal ?? 0) : 0;
  const count = isActive ? (featured?.count ?? 0) : 0;
  const cellCount = Math.min(goal, 12); // keep the grid tidy for big goals
  const filled = Math.min(count, cellCount);

  const activityLabel = (id?: string) =>
    tally.find((t) => t.id === id)?.label ?? "stamps";

  const badgeLine = featured
    ? `${activityLabel(featured.activity).toLowerCase()} · fill the card to unlock ${featured.badge.emoji} ${featured.badge.name}.`
    : "No stamp badge yet. Your admin designs these, then your card starts filling automatically.";

  return (
    <div className="nx-card-lab">
      <header className="top">
        <p className="sc">Nexus · Profile page</p>
        <h1>Your profile is your library card</h1>
        <p>
          Nexus is a library, so the profile is a library card. One object, a few
          quiet rows, nothing else. Flip the card to see your stamps: every
          qualifying action your admin chose earns one, and the card reads your
          progress as N / goal.
        </p>
        <div className="seg" role="group" aria-label="Show state">
          <button
            type="button"
            data-st="active"
            aria-pressed={isActive}
            onClick={() => setPreview("active")}
          >
            Active member
          </button>
          <button
            type="button"
            data-st="new"
            aria-pressed={!isActive}
            onClick={() => setPreview("new")}
          >
            New member
          </button>
        </div>
      </header>

      <main className="stage">
        {/* ---------- Front of the card ---------- */}
        <figure className="slot">
          <figcaption>
            <b>Paper</b>
            <span>Front of the card</span>
          </figcaption>
          <div
            className="phone"
            data-theme="paper"
            data-flipped="0"
            data-key={preview}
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
                    <section className="face front" aria-label="Front of your card">
                      <div className="ch">
                        <i className="sym" />
                        <span>KIUT Study Hub · Library card</span>
                      </div>
                      <div className="nm">{user?.name ?? "Your full name"}</div>
                      <div className="meta">
                        <span className="sel">
                          <span className="v" />
                          <span>{user?.course ?? "Not sure yet"}</span>
                        </span>
                        <span className="dot">·</span>
                        <span className="sel">
                          <span className="v" />
                          <span>{user?.yearOfStudy ?? "None"}</span>
                        </span>
                      </div>
                      <div className="regl">Registration no.</div>
                      <div className="rg">{user?.regNumber ?? "—"}</div>
                      <div className="rstamp" aria-label="Badge">
                        <span className="identity-word">
                          {user?.badge === "custom" && user?.customBadge
                            ? user.customBadge
                            : (user?.name ?? "Student")}
                        </span>
                        <small>KIUT · Nexus</small>
                      </div>
                    </section>
                  </div>
                </div>

                <div className="tally">
                  <div className="tx">
                    {tally.map((t) => (
                      <span key={t.id} className="count">
                        {t.label} <b>{isActive ? t.count : 0}</b>
                      </span>
                    ))}
                  </div>
                  <button
                    className="link flip"
                    type="button"
                    aria-pressed={flipped}
                    onClick={() => setFlipped((p) => !p)}
                  >
                    <span className="fl">{flipped ? "Flip back" : "Flip"}</span>
                  </button>
                </div>

                <Prefs
                  soundOn={soundOn}
                  setSoundOn={setSoundOn}
                  notifyOn={notifyOn}
                  setNotifyOn={setNotifyOn}
                  theme={theme}
                  setTheme={setTheme}
                />

                <Account
                  confirmOpen={confirmOpen}
                  setConfirmOpen={setConfirmOpen}
                  confirmText={confirmText}
                  setConfirmText={setConfirmText}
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

        {/* ---------- Back of the card (stamps) ---------- */}
        <figure className="slot">
          <figcaption>
            <b>Stamps</b>
            <span>Back of the card : N / goal</span>
          </figcaption>
          <div
            className="phone"
            data-theme="neon"
            data-flipped="1"
            data-key={preview}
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
                    <section className="face back" aria-label="Stamps">
                      <div className="bh">
                        <p className="script">
                          {featured ? featured.badge.name : "Stamp card"}
                        </p>
                        <span>Date stamped</span>
                      </div>
                      <div className="grid">
                        {Array.from({ length: cellCount }).map((_, i) =>
                          i < filled ? (
                            <div
                              key={`s-${i}`}
                              className="ds"
                              data-need="active"
                              style={
                                { ["--r"]: `${5 * ((i % 3) - 1)}deg` } as CSSProperties
                              }
                            >
                              <i>
                                <b>{featured?.badge.emoji ?? "✓"}</b>
                              </i>
                            </div>
                          ) : (
                            <div key={`e-${i}`} className="ds" />
                          ),
                        )}
                        {cellCount === 0 &&
                          Array.from({ length: 12 }).map((_, i) => (
                            <div key={`empty-${i}`} className="ds" />
                          ))}
                      </div>
                      <div className="bcap">
                        <b>
                          {count} / {goal || "—"}
                        </b>{" "}
                        {badgeLine}
                      </div>
                    </section>
                  </div>
                </div>

                <div className="tally">
                  <div className="tx">
                    {tally.map((t) => (
                      <span key={t.id} className="count">
                        {t.label} <b>{isActive ? t.count : 0}</b>
                      </span>
                    ))}
                  </div>
                </div>

                <Prefs
                  soundOn={soundOn}
                  setSoundOn={setSoundOn}
                  notifyOn={notifyOn}
                  setNotifyOn={setNotifyOn}
                  theme={theme}
                  setTheme={setTheme}
                />

                <Account
                  confirmOpen={confirmOpen}
                  setConfirmOpen={setConfirmOpen}
                  confirmText={confirmText}
                  setConfirmText={setConfirmText}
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

      <section className="notes" aria-label="Design notes">
        <div>
          <h3>What it replaces</h3>
          <p>
            Five stat cards, the details form, two notification cards, the
            badges card, the question banks card and the red delete card. The
            page now has one object (the card) and three plain rows.
          </p>
        </div>
        <div>
          <h3>Why it’s Nexus</h3>
          <p>
            Your badge is the rubber stamp on the card. Admins pick an activity
            and a goal, and the back of the card fills itself : reading N / goal
            — so progress is something you see, not a number in a box.
          </p>
        </div>
        <div>
          <h3>Activity tally</h3>
          <p>
            The row under the card counts each activity type live (uploads,
            approved, question banks, saved). New natures are added in one
            registry, so the tally and the badge builder grow together.
          </p>
        </div>
      </section>
    </div>
  );
}

function Prefs({
  soundOn,
  setSoundOn,
  notifyOn,
  setNotifyOn,
  theme,
  setTheme,
}: {
  soundOn: boolean;
  setSoundOn: (v: boolean) => void;
  notifyOn: boolean;
  setNotifyOn: (v: boolean) => void;
  theme: string;
  setTheme: (v: string) => void;
}) {
  const themes: { id: string; label: string; cls: string }[] = [
    { id: "paper", label: "Paper", cls: "p" },
    { id: "golden", label: "Golden", cls: "g" },
    { id: "neon", label: "Neon", cls: "n" },
    { id: "kiut", label: "KIUT", cls: "k" },
  ];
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
              aria-pressed={theme === t.id}
              onClick={() => {
                setTheme(t.id);
                toast(`${t.label} notebook`);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function Account({
  confirmOpen,
  setConfirmOpen,
  confirmText,
  setConfirmText,
  onSignOut,
}: {
  confirmOpen: boolean;
  setConfirmOpen: (v: boolean) => void;
  confirmText: string;
  setConfirmText: (v: string) => void;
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

function BottomNav({ on }: { on: string }) {
  const items = [
    { label: "Home", Icon: House },
    { label: "Search", Icon: MagnifyingGlass },
    { label: "Upload", Icon: UploadSimple },
    { label: "Library", Icon: BookmarkSimple },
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
