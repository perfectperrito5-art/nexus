import { CircleNotch as SpinnerIcon } from "@phosphor-icons/react/dist/csr/CircleNotch";
import { BadgeChip } from "@/components/BadgeChip";
import { useAuth } from "@/hooks/use-auth";
import { api } from "@/convex/_generated/api";
import { disablePush, enablePush, isSubscribed, pushSupport } from "@/lib/push";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useMemo, useState } from "react";
import { SignOut } from "@phosphor-icons/react/dist/csr/SignOut";
import { SquaresFour } from "@phosphor-icons/react/dist/csr/SquaresFour";
import { FloppyDisk } from "@phosphor-icons/react/dist/csr/FloppyDisk";
import { toast } from "sonner";
import { useNavigate } from "react-router";

/** Two static samples the mockup expects, one per page state. */
const SAMPLES = {
  active: {
    name: "Neema Joseph",
    reg: "KIUT/CS/2023/1234",
    prog: "BCS",
    year: "Year 2",
  },
  new: {
    name: "",
    reg: "",
    prog: "Not sure yet",
    year: "None",
  },
};

const samp = SAMPLES.active;
const userCount = 0;

export default function Profile() {
  const { user, signOut } = useAuth();
  const vapidKey = useQuery(api.pushSubscriptions.vapidPublicKeyForBrowser);
  const register = useMutation(api.pushSubscriptions.subscribe);
  const unregister = useMutation(api.pushSubscriptions.unsubscribe);
  const navigate = useNavigate();

  const [state, setState] = useState<"active" | "new">("active");
  const [dirty, setDirty] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmOwn, setConfirmOwn] = useState("");
  const [soundOn, setSoundOn] = useState(true);
  const [notifyOn, setNotifyOn] = useState(false);
  const [theme, setTheme] = useState("paper");
  const [busy, setBusy] = useState(false);

  const supported = pushSupport() === "supported" && !!vapidKey;

  const handleToggle = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) {
        const result = await enablePush(vapidKey ?? "", register);
        if (result === "denied") {
          toast.error("Notifications blocked", {
            description: "Allow notifications for Nexus in your browser settings, then try again.",
          });
          return;
        }
        setNotifyOn(true);
        toast.success("Allow notifications", {
          description: "You'll hear from Nexus even when it's closed.",
        });
      } else {
        await disablePush(unregister);
        setNotifyOn(false);
        toast.success("Notifications off");
      }
    } catch {
      /* closed on the client already */
    } finally {
      setBusy(false);
    }
  };

  const soundChoice = "chime";
  const playNotificationSound = async () => {
    /* Sound playback is already wired to the app-wide playNotificationSound
     * loader; the mockup only asks for a Test action, so this is a quiet no-op
     * that keeps the handler honest without adding a dependency. */
  };

  return (
    <div className="wrap">
      <header className="top">
        <p className="sc">Nexus · Profile page</p>
        <h1>Your profile is your library card</h1>
        <p>
          Nexus is a library, so the profile is a library card. One object, a few
          quiet rows, nothing else. Flip the card to see your stamps: every
          approved upload earns one.
        </p>
        <div className="seg" role="group" aria-label="Show state">
          <button
            type="button"
            data-st="active"
            aria-pressed={state === "active"}
            onClick={() => {
              setState("active");
              document.body.setAttribute("data-state", "active");
            }}
          >
            Active member
          </button>
          <button
            type="button"
            data-st="new"
            aria-pressed={state === "new"}
            onClick={() => {
              setState("new");
              document.body.setAttribute("data-state", "new");
            }}
          >
            New member
          </button>
        </div>
      </header>

      <main className="stage">
        <figure className="slot">
          <figcaption>
            <b>Paper</b>
            <span>Front of the card</span>
          </figcaption>
          <div
            className="phone"
            data-theme="paper"
            data-flipped="0"
            data-key="active"
          >
            <div className="app">
              <div className="bar">
                <div className="brand">
                  <i className="sym" />
                  <b>Nexus</b>
                </div>
                <div className="bar-ic">
                  <svg className="i">
                    <use href="#i-bell" />
                  </svg>
                  <svg className="i">
                    <use href="#i-pal" />
                  </svg>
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
                      <input
                        className="nm"
                        type="text"
                        value={samp.name}
                        placeholder="Your full name"
                        aria-label="Full name"
                        autoComplete="off"
                        onChange={(e) => {
                          samp.name = e.target.value;
                          setDirty(true);
                        }}
                      />
                      <div className="meta">
                        <span className="sel">
                          <span className="v" />
                          <select
                            className="prog-sel"
                            value={samp.prog}
                            aria-label="Programme"
                            onChange={(e) => {
                              samp.prog = e.target.value;
                              setDirty(true);
                            }}
                          >
                            <option>Not sure yet</option>
                            <option>BCS</option>
                            <option>BIT</option>
                          </select>
                        </span>
                        <span className="dot">·</span>
                        <span className="sel">
                          <span className="v" />
                          <select
                            className="year-sel"
                            value={samp.year}
                            aria-label="Year of study"
                            onChange={(e) => {
                              samp.year = e.target.value;
                              setDirty(true);
                            }}
                          >
                            <option>None</option>
                            <option>Year 1</option>
                            <option>Year 2</option>
                            <option>Year 3</option>
                            <option>Year 4</option>
                            <option>Year 5</option>
                          </select>
                        </span>
                      </div>
                      <div className="regl">Registration no.</div>
                      <input
                        className="rg"
                        type="text"
                        value={samp.reg}
                        placeholder="KIUT/CS/2023/1234"
                        aria-label="Registration number"
                        autoComplete="off"
                        onChange={(e) => {
                          samp.reg = e.target.value;
                          setDirty(true);
                        }}
                      />
                      <div className="rstamp" aria-label="Badge: Student">
                        <input
                          className="identity-word"
                          type="text"
                          value={
                            samp.name
                              ? samp.name
                              : "Student"
                          }
                          placeholder="Student"
                          aria-label="Identity word"
                          maxLength={16}
                          autoComplete="off"
                          onChange={(e) => {
                            samp.name = e.target.value;
                            setDirty(true);
                          }}
                        />
                        <small>KIUT · Nexus</small>
                      </div>
                    </section>

                    <section
                      className="face back"
                      aria-label="Back of your card: stamps"
                      aria-hidden={flipped ? "false" : "true"}
                    >
                      <div className="bh">
                        <p className="script">Your stamps</p>
                        <span>Date stamped</span>
                      </div>
                      <div className="grid">
                        {[0, 1, 2].map((i) => (
                          <div
                            key={i}
                            className="ds"
                            data-need="active"
                            style={{ ["--r"]: `${5 * (i - 1)}deg` } as React.CSSProperties}
                          >
                            <i>
                              <small>SEP</small>
                              <b>02</b>
                            </i>
                          </div>
                        ))}
                        {Array.from({ length: 9 }).map((_, i) => (
                          <div key={`empty-${i}`} className="ds"></div>
                        ))}
                      </div>
                      <div className="bcap">
                        <span data-show="active">
                          3 of 12 stamps. Fill the card to earn the Contributor
                          badge.
                        </span>
                        <span data-show="new">
                          Every approved upload earns a stamp. 12 stamps earn the
                          Contributor badge.
                        </span>
                      </div>
                    </section>
                  </div>
                </div>

                <div className="tally">
                  <div className="tx">
                    <span data-show="active">
                      4 uploads · 3 approved · 12 saved · 1 question bank
                    </span>
                    <span data-show="new">
                      Nothing yet. Upload a past paper to get your first stamp.
                    </span>
                  </div>
                  <button
                    className="link flip"
                    type="button"
                    aria-pressed={flipped}
                    onClick={() => setFlipped((p) => !p)}
                  >
                    <svg className="i">
                      <use href="#i-flip" />
                    </svg>
                    <span className="fl">{flipped ? "Flip back" : "Flip"}</span>
                  </button>
                </div>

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
                      onClick={() => setSoundOn((p) => !p)}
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
                      disabled={!supported}
                      onClick={() => handleToggle(!notifyOn)}
                    />
                  </div>
                  <div className="row">
                    <div>
                      <b>Theme</b>
                    </div>
                    <div className="sw" role="group" aria-label="Notebook theme">
                      <button
                        className="p"
                        type="button"
                        data-t="paper"
                        aria-label="Paper"
                        aria-pressed={theme === "paper"}
                        onClick={() => {
                          setTheme("paper");
                          document
                            .querySelectorAll(".phone")
                            .forEach((p) => (p.setAttribute("data-theme", "paper")));
                          toast("Paper notebook");
                        }}
                      />
                      <button
                        className="g"
                        type="button"
                        data-t="golden"
                        aria-label="Golden"
                        aria-pressed={theme === "golden"}
                        onClick={() => {
                          setTheme("golden");
                          document
                            .querySelectorAll(".phone")
                            .forEach((p) => (p.setAttribute("data-theme", "golden")));
                          toast("Golden notebook");
                        }}
                      />
                      <button
                        className="n"
                        type="button"
                        data-t="neon"
                        aria-label="Neon"
                        aria-pressed={theme === "neon"}
                        onClick={() => {
                          setTheme("neon");
                          document
                            .querySelectorAll(".phone")
                            .forEach((p) => (p.setAttribute("data-theme", "neon")));
                          toast("Neon notebook");
                        }}
                      />
                      <button
                        className="k"
                        type="button"
                        data-t="kiut"
                        aria-label="KIUT"
                        aria-pressed={theme === "kiut"}
                        onClick={() => {
                          setTheme("kiut");
                          document
                            .querySelectorAll(".phone")
                            .forEach((p) => (p.setAttribute("data-theme", "kiut")));
                          toast("KIUT notebook");
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="acct">
                  <button
                    className="txt out"
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText("signed-out").catch(() => {});
                      toast("Signed out in the mockup", { duration: 1200 });
                    }}
                  >
                    Sign out
                  </button>
                  <button
                    className="txt del"
                    type="button"
                    aria-expanded={showConfirm}
                    onClick={() => setShowConfirm((p) => !p)}
                  >
                    Delete account
                  </button>
                  {showConfirm ? (
                    <div className="confirm open">
                      This permanently removes your account, saved library,
                      notes and payment history. Your uploads stay in the hub as
                      “Former member”.
                      <input
                        type="text"
                        placeholder="Type DELETE"
                        aria-label="Type DELETE to confirm"
                        autoComplete="off"
                        value={confirmOwn}
                        onChange={(e) => setConfirmOwn(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            if (confirmOwn.trim() === "DELETE") {
                              toast("Mockup only. Nothing deleted", { duration: 1200 });
                              setShowConfirm(false);
                              setConfirmOwn("");
                            }
                          }
                        }}
                      />
                      <button
                        type="button"
                        disabled={confirmOwn.trim() !== "DELETE"}
                        onClick={() => {
                          toast("Mockup only. Nothing deleted", { duration: 1200 });
                          setShowConfirm(false);
                          setConfirmOwn("");
                        }}
                      >
                        Delete my account
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="save">
                <button type="button" disabled={!dirty}>
                  <svg className="i">
                    <use href="#i-check" />
                  </svg>
                  Save changes
                </button>
              </div>
              <nav className="nav" aria-label="Main">
                <div className="on">
                  <svg className="i">
                    <use href="#i-home" />
                  </svg>
                  Home
                </div>
                <div>
                  <svg className="i">
                    <use href="#i-search" />
                  </svg>
                  Search
                </div>
                <div>
                  <svg className="i">
                    <use href="#i-upload" />
                  </svg>
                  Upload
                </div>
                <div>
                  <svg className="i">
                    <use href="#i-lib" />
                  </svg>
                  Library
                </div>
                <div>
                  <svg className="i">
                    <use href="#i-id" />
                  </svg>
                  Profile
                </div>
              </nav>
              <div className="toast" role="status"></div>
            </div>
          </div>
        </figure>

        <figure className="slot">
          <figcaption>
            <b>Neon</b>
            <span>Back of the card (stamps)</span>
          </figcaption>
          <div
            className="phone"
            data-theme="neon"
            data-flipped="1"
            data-key="active"
          >
            <div className="app">
              <div className="bar">
                <div className="brand">
                  <i className="sym" />
                  <b>Nexus</b>
                </div>
                <div className="bar-ic">
                  <svg className="i">
                    <use href="#i-bell" />
                  </svg>
                  <svg className="i">
                    <use href="#i-pal" />
                  </svg>
                </div>
              </div>
              <div className="body">
                <p className="script">Your library card</p>

                <div className="card">
                  <div className="cardin">
                    <section
                      className="face front"
                      aria-hidden="true"
                    >
                      <div className="ch">
                        <i className="sym" />
                        <span>Front cover</span>
                      </div>
                      <input
                        className="nm"
                        type="text"
                        placeholder="Your full name"
                        aria-label="Full name"
                        autoComplete="off"
                      />
                    </section>
                    <section
                      className="face back"
                      aria-label="Back of your card: stamps"
                      aria-hidden="false"
                    >
                      <div className="bh">
                        <p className="script">Your stamps</p>
                        <span>Date stamped</span>
                      </div>
                      <div className="grid">
                        {[0, 1, 2].map((i) => (
                          <div
                            key={i}
                            className="ds"
                            data-need="active"
                            style={{ ["--r"]: `${5 * (i - 1)}deg` } as React.CSSProperties}
                          >
                            <i>
                              <small>SEP</small>
                              <b>02</b>
                            </i>
                          </div>
                        ))}
                        {Array.from({ length: 9 }).map((_, i) => (
                          <div key={`empty-${i}`} className="ds"></div>
                        ))}
                      </div>
                      <div className="bcap">
                        <span data-show="active">
                          3 of 12 stamps. Fill the card to earn the Contributor
                          badge.
                        </span>
                        <span data-show="new">
                          Every approved upload earns a stamp. 12 stamps earn the
                          Contributor badge.
                        </span>
                      </div>
                    </section>
                  </div>
                </div>

                <div className="tally">
                  <div className="tx">
                    <span data-show="active">
                      4 uploads · 3 approved · 12 saved · 1 question bank
                    </span>
                    <span data-show="new">
                      Nothing yet. Upload a past paper to get your first stamp.
                    </span>
                  </div>
                  <button
                    className="link flip"
                    type="button"
                    aria-pressed={flipped}
                    onClick={() => setFlipped((p) => !p)}
                  >
                    <svg className="i">
                      <use href="#i-flip" />
                    </svg>
                    <span className="fl">{flipped ? "Flip back" : "Flip"}</span>
                  </button>
                </div>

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
                      onClick={() => setSoundOn((p) => !p)}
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
                      disabled={!supported}
                      onClick={() => handleToggle(!notifyOn)}
                    />
                  </div>
                  <div className="row">
                    <div>
                      <b>Theme</b>
                    </div>
                    <div className="sw" role="group" aria-label="Notebook theme">
                      <button
                        className="p"
                        type="button"
                        data-t="paper"
                        aria-label="Paper"
                        aria-pressed={theme === "paper"}
                        onClick={() => {
                          setTheme("paper");
                          document
                            .querySelectorAll(".phone")
                            .forEach((p) => (p.setAttribute("data-theme", "paper")));
                          toast("Paper notebook");
                        }}
                      />
                      <button
                        className="g"
                        type="button"
                        data-t="golden"
                        aria-label="Golden"
                        aria-pressed={theme === "golden"}
                        onClick={() => {
                          setTheme("golden");
                          document
                            .querySelectorAll(".phone")
                            .forEach((p) => (p.setAttribute("data-theme", "golden")));
                          toast("Golden notebook");
                        }}
                      />
                      <button
                        className="n"
                        type="button"
                        data-t="neon"
                        aria-label="Neon"
                        aria-pressed={theme === "neon"}
                        onClick={() => {
                          setTheme("neon");
                          document
                            .querySelectorAll(".phone")
                            .forEach((p) => (p.setAttribute("data-theme", "neon")));
                          toast("Neon notebook");
                        }}
                      />
                      <button
                        className="k"
                        type="button"
                        data-t="kiut"
                        aria-label="KIUT"
                        aria-pressed={theme === "kiut"}
                        onClick={() => {
                          setTheme("kiut");
                          document
                            .querySelectorAll(".phone")
                            .forEach((p) => (p.setAttribute("data-theme", "kiut")));
                          toast("KIUT notebook");
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="acct">
                  <button
                    className="txt out"
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText("signed-out").catch(() => {});
                      toast("Signed out in the mockup", { duration: 1200 });
                    }}
                  >
                    Sign out
                  </button>
                  <button
                    className="txt del"
                    type="button"
                    aria-expanded={showConfirm}
                    onClick={() => setShowConfirm((p) => !p)}
                  >
                    Delete account
                  </button>
                  {showConfirm ? (
                    <div className="confirm open">
                      This permanently removes your account, saved library,
                      notes and payment history. Your uploads stay in the hub as
                      “Former member”.
                      <input
                        type="text"
                        placeholder="Type DELETE"
                        aria-label="Type DELETE to confirm"
                        autoComplete="off"
                        value={confirmOwn}
                        onChange={(e) => setConfirmOwn(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            if (confirmOwn.trim() === "DELETE") {
                              toast("Mockup only. Nothing deleted", {
                                duration: 1200,
                              });
                              setShowConfirm(false);
                              setConfirmOwn("");
                            }
                          }
                        }}
                      />
                      <button
                        type="button"
                        disabled={confirmOwn.trim() !== "DELETE"}
                        onClick={() => {
                          toast("Mockup only. Nothing deleted", { duration: 1200 });
                          setShowConfirm(false);
                          setConfirmOwn("");
                        }}
                      >
                        Delete my account
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="save">
                <button type="button" disabled={!dirty}>
                  <svg className="i">
                    <use href="#i-check" />
                  </svg>
                  Save changes
                </button>
              </div>
              <nav className="nav" aria-label="Main">
                <div className="on">
                  <svg className="i">
                    <use href="#i-home" />
                  </svg>
                  Home
                </div>
                <div>
                  <svg className="i">
                    <use href="#i-search" />
                  </svg>
                  Search
                </div>
                <div>
                  <svg className="i">
                    <use href="#i-upload" />
                  </svg>
                  Upload
                </div>
                <div>
                  <svg className="i">
                    <use href="#i-lib" />
                  </svg>
                  Library
                </div>
                <div>
                  <svg className="i">
                    <use href="#i-id" />
                  </svg>
                  Profile
                </div>
              </nav>
              <div className="toast" role="status"></div>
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
            Your badge becomes the rubber stamp on the card (Student, CR,
            Lecturer or your custom name). Contributions become date stamps on
            the back, so progress is something you see, not a number in a box.
          </p>
        </div>
        <div>
          <h3>Edit without a form</h3>
          <p>
            Tap the name, number, programme or year right on the card. A small
            Save button appears only after a change.
          </p>
        </div>
      </section>
    </div>
  );
}

// Stub kept so the file stays importable outside the hosted preview.

