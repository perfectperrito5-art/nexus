/**
 * Notification sounds for the Nexus bell. Synthesized with the Web Audio API
 * so no audio files are shipped — they work offline and weigh nothing.
 *
 * Choices: "chime" (soft two-note), "pop" (short playful blip),
 * "bell" (classic school bell), "off" (silence).
 */
export type SoundChoice = "chime" | "pop" | "bell";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  // Resume after a user gesture (browsers start contexts suspended).
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Play a single oscillator tone with an exponential decay envelope. */
function tone(
  ac: AudioContext,
  freq: number,
  start: number,
  duration: number,
  volume = 0.22,
  type: OscillatorType = "sine",
) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, ac.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(volume, ac.currentTime + start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(ac.currentTime + start);
  osc.stop(ac.currentTime + start + duration + 0.05);
}

export function playNotificationSound(choice: SoundChoice | "off" | null | undefined) {
  const ac = audio();
  if (!ac || choice === "off" || !choice) return;
  try {
    if (choice === "chime") {
      // Soft ascending two-note — easy on the ears in a lecture hall.
      tone(ac, 659.25, 0, 0.55, 0.18); // E5
      tone(ac, 880, 0.16, 0.75, 0.16); // A5
    } else if (choice === "pop") {
      // Short playful blip (triangle) — a light "hey, something new".
      tone(ac, 520, 0, 0.18, 0.22, "triangle");
      tone(ac, 780, 0.08, 0.22, 0.2, "triangle");
    } else if (choice === "bell") {
      // Classic school bell: fundamental + a quiet harmonic.
      tone(ac, 1046.5, 0, 0.9, 0.16); // C6
      tone(ac, 2093, 0, 0.5, 0.05); // C7
      tone(ac, 1046.5, 0.28, 0.9, 0.1); // second strike
    }
  } catch {
    // Audio is best-effort; never let a sound break the app.
  }
}