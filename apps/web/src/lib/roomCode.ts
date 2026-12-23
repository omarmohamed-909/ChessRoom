/** A pasted invite is only a source of six characters. Never follow a pasted URL. */
export function normalizeRoomCode(value: string) {
  const normalized = value.trim().replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
  const invite = normalized.match(/^(?:https?:\/\/[^/\s]+)?\/room\/([a-z2-9]{6})\/?(?:[?#].*)?$/i);
  return (invite?.[1] ?? normalized.replace(/[\s-]/g, '')).toUpperCase();
}
