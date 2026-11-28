const STORAGE_KEY = "atoms.pending.access";

export type PendingAccessKind = "initial" | "continue" | "follow-up";

/**
 * Where to send the visitor after a platform-key denial.
 * This record must never contain an API key.
 */
export type PendingAccess = {
  returnTo: string;
  kind: PendingAccessKind;
  prompt?: string;
  replayAvailable?: boolean;
  messageZh?: string;
};

const SETTINGS_DENIAL_CODES = new Set([
  "demo_exhausted",
  "platform_budget",
  "byok_required",
]);

/** Same-origin path only. Drops open redirects and settings loops. */
export function safeReturnPath(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (trimmed.includes("\\") || trimmed.includes("://") || /\s/.test(trimmed)) return null;
  if (
    trimmed === "/settings" ||
    trimmed.startsWith("/settings/") ||
    trimmed.startsWith("/settings?") ||
    trimmed.startsWith("/settings#")
  ) {
    return null;
  }
  return trimmed;
}

export function settingsPath(returnTo: string): string {
  const safe = safeReturnPath(returnTo) ?? "/";
  return `/settings?return=${encodeURIComponent(safe)}`;
}

export function currentReturnPath(): string {
  if (typeof window === "undefined") return "/";
  return safeReturnPath(`${window.location.pathname}${window.location.search}`) ?? "/";
}

export function readPendingAccess(): PendingAccess | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingAccess> & { apiKey?: unknown };
    if ("apiKey" in parsed) return null;
    const returnTo = safeReturnPath(typeof parsed.returnTo === "string" ? parsed.returnTo : null);
    if (!returnTo) return null;
    if (parsed.kind !== "initial" && parsed.kind !== "continue" && parsed.kind !== "follow-up") {
      return null;
    }
    const prompt = typeof parsed.prompt === "string" ? parsed.prompt.trim() : "";
    const messageZh = typeof parsed.messageZh === "string" ? parsed.messageZh.trim() : "";
    return {
      returnTo,
      kind: parsed.kind,
      ...(prompt ? { prompt } : {}),
      ...(parsed.replayAvailable === true ? { replayAvailable: true } : {}),
      ...(messageZh ? { messageZh } : {}),
    };
  } catch {
    return null;
  }
}

export function writePendingAccess(value: PendingAccess | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!value) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    const returnTo = safeReturnPath(value.returnTo) ?? "/";
    const prompt = value.prompt?.trim() ?? "";
    const messageZh = value.messageZh?.trim() ?? "";
    const payload: PendingAccess = {
      returnTo,
      kind: value.kind,
      ...(prompt ? { prompt } : {}),
      ...(value.replayAvailable ? { replayAvailable: true } : {}),
      ...(messageZh ? { messageZh } : {}),
    };
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Private mode can reject storage; the return query still brings them back.
  }
}

export function stageSettingsVisit(input: {
  kind: PendingAccessKind;
  prompt?: string;
  replayAvailable?: boolean;
  messageZh?: string;
}): string {
  const returnTo = currentReturnPath();
  writePendingAccess({
    returnTo,
    kind: input.kind,
    prompt: input.prompt,
    replayAvailable: input.replayAvailable,
    messageZh: input.messageZh,
  });
  return settingsPath(returnTo);
}

/**
 * Open settings when the server refused a platform key and this tab has no
 * usable session key. An invalid key also goes to settings: the generate
 * surface no longer has a place to correct it.
 */
export function shouldOpenSettings(input: {
  code?: string;
  hasByokSession: boolean;
}): boolean {
  if (input.code === "byok_invalid") return true;
  if (input.hasByokSession) return false;
  return typeof input.code === "string" && SETTINGS_DENIAL_CODES.has(input.code);
}
