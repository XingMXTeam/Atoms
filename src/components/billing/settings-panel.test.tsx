import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BYOK_KEY_HEADER } from "@/lib/llm/byok";
import { writePendingAccess } from "./pending-access";
import { SettingsPanel } from "./settings-panel";

const routerPush = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush }),
}));

afterEach(() => {
  routerPush.mockClear();
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("SettingsPanel", () => {
  it("collects a session key without the model-source radios", async () => {
    render(<SettingsPanel returnTo="/projects/p1?run=r1" />);

    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByText("模型来源")).toBeNull();
    expect(screen.getByRole("button", { name: "改用演示回放" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("API Key"), {
      target: { value: "gemini-key-123456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存并返回" }));

    await waitFor(() =>
      expect(routerPush).toHaveBeenCalledWith("/projects/p1?run=r1"),
    );
    const stored = window.sessionStorage.getItem("atoms.byok.session") ?? "";
    expect(stored).toContain("gemini-key-123456");
    expect(document.cookie).not.toContain("gemini-key-123456");
    expect(window.localStorage.getItem("atoms.byok.session")).toBeNull();
  });

  it("shows a denied generation and can start 演示回放 without sending the key", async () => {
    writePendingAccess({
      returnTo: "/",
      kind: "initial",
      prompt: "做一个待办清单",
      replayAvailable: true,
      messageZh: "免费演示已用完，请到设置页填写密钥",
    });
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      expect(headers.get(BYOK_KEY_HEADER)).toBeNull();
      expect(JSON.parse(String(init?.body))).toEqual({
        prompt: "做一个待办清单",
        useReplay: true,
      });
      return {
        ok: true,
        json: async () => ({
          projectId: "project-replay",
          runId: "run-replay",
          mode: "replay",
          label: "演示回放",
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<SettingsPanel returnTo="/" />);

    await waitFor(() =>
      expect(screen.getByText("免费演示已用完，请到设置页填写密钥")).toBeTruthy(),
    );
    expect(
      (screen.getByLabelText("演示回放的需求") as HTMLTextAreaElement).value,
    ).toBe("做一个待办清单");

    fireEvent.click(screen.getByRole("button", { name: "改用演示回放" }));

    await waitFor(() =>
      expect(routerPush).toHaveBeenCalledWith(
        "/projects/project-replay?run=run-replay&provider=replay",
      ),
    );
  });

  it("does not save an incomplete key", () => {
    render(<SettingsPanel returnTo={null} />);
    fireEvent.change(screen.getByLabelText("API Key"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "保存密钥" }));
    expect(screen.getByRole("alert").textContent).toContain("API Key");
    expect(window.sessionStorage.getItem("atoms.byok.session")).toBeNull();
    expect(routerPush).not.toHaveBeenCalled();
  });
});
