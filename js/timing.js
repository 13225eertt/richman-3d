/** Readable linger times for phones. Fast/test mode keeps the old short pauses. */

export const TOAST_MS = 4200;
export const CUTIN_MS = 5200;
export const EVENT_LINGER_MS = 5200;
export const SPIRIT_BANNER_MS = 3800;
export const SPEECH_BUBBLE_MS = 3300;
export const SPEECH_COOLDOWN_MS = 900;
export const AI_CARD_LINGER_MS = 4200;

const READABLE_EVENTS = new Set(["fate", "news", "info", "magic", "toll", "tax", "detain"]);

export function aiEventPauseMs(type, fast = false) {
  if (fast) return 70;
  if (READABLE_EVENTS.has(type)) return EVENT_LINGER_MS;
  if (type === "minigame") return 480;
  if (type === "buy" || type === "upgrade" || type === "raise") return 900;
  return 700;
}

export function isReadableEvent(type) {
  return READABLE_EVENTS.has(type);
}
