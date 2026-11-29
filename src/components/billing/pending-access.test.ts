/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from "vitest";
import {
  readPendingAccess,
  safeReturnPath,
  settingsPath,
  shouldOpenSettings,
  stageSettingsVisit,
  writePendingAccess,
} from "./pending-access";

afterEach(() => {
  window.sessionStorage.clear();
  window.history.pushState({}, "", "/");
});

describe("safeReturnPath", () => {
  it("keeps same-origin paths and drops open redirects", () => {
    expect(safeReturnPath("/")).toBe("/");
    expect(safeReturnPath("/projects/p1?run=r1")).toBe("/projects/p1?run=r1");
    expect(safeReturnPath("https://evil.example/phish")).toBeNull();
    expect(safeReturnPath("//evil.example")).toBeNull();
    expect(safeReturnPath("/\\evil.example")).toBeNull();
    expect(safeReturnPath("/settings")).toBeNull();
    expect(safeReturnPath("/settings?return=/")).toBeNull();
    expect(safeReturnPath("javascript:alert(1)")).toBeNull();
  });
});

describe("settings handoff", () => {
  it("opens settings only when a platform key was refused without a session key", () => {
    expect(shouldOpenSettings({ code: "demo_exhausted", hasByokSession: false })).toBe(true);
    expect(shouldOpenSettings({ code: "platform_budget", hasByokSession: false })).toBe(true);
    expect(shouldOpenSettings({ code: "byok_required", hasByokSession: false })).toBe(true);
    expect(shouldOpenSettings({ code: "byok_required", hasByokSession: true })).toBe(false);
    expect(shouldOpenSettings({ code: "byok_invalid", hasByokSession: true })).toBe(true);
    expect(shouldOpenSettings({ code: "turnstile_required", hasByokSession: false })).toBe(false);
  });

  it("stores the return prompt without an API key", () => {
    window.history.pushState({}, "", "/projects/p1?run=r1");
    const href = stageSettingsVisit({
      kind: "follow-up",
      prompt: "把按钮改成蓝色",
      messageZh: "请到设置页填写密钥",
    });
    expect(href).toBe(
      `/settings?return=${encodeURIComponent("/projects/p1?run=r1")}`,
    );
    const raw = window.sessionStorage.getItem("atoms.pending.access") ?? "";
    expect(raw).not.toMatch(/apiKey/i);
    expect(readPendingAccess()).toMatchObject({
      kind: "follow-up",
      prompt: "把按钮改成蓝色",
      returnTo: "/projects/p1?run=r1",
    });
  });

  it("drops a pending record that smuggled a key", () => {
    window.sessionStorage.setItem(
      "atoms.pending.access",
      JSON.stringify({
        returnTo: "/",
        kind: "initial",
        prompt: "待办",
        apiKey: "secret-key-123456",
      }),
    );
    expect(readPendingAccess()).toBeNull();
    writePendingAccess(null);
    expect(window.sessionStorage.getItem("atoms.pending.access")).toBeNull();
  });

  it("builds a settings URL from a safe return path", () => {
    expect(settingsPath("/projects/abc")).toBe(
      `/settings?return=${encodeURIComponent("/projects/abc")}`,
    );
    expect(settingsPath("https://evil.example")).toBe(
      `/settings?return=${encodeURIComponent("/")}`,
    );
  });
});
