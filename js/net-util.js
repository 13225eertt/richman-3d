/** Shared room-code helpers for the browser and the Node server. */

export function normalizeRoomCode(raw) {
  const text = String(raw || "").trim();
  if (!text) return "";
  const fromUrl = text.match(/[?&]room=([A-Za-z0-9][A-Za-z0-9\s-]*)/i);
  const src = fromUrl ? fromUrl[1] : text;
  return src.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export const JOIN_ERRORS = {
  ROOM_NOT_FOUND: "房间不存在，请检查房间号",
  ROOM_STARTED: "该房间已开局，无法中途加入",
  ROOM_FULL: "房间已满（最多4人）",
  RECONNECT_FAILED: "重连失败，请重新加入",
  SERVER_WAKING: "服务器正在唤醒，正在重试…",
};
