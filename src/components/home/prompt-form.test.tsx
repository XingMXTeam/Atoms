import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BYOK_KEY_HEADER } from "@/lib/llm/byok";
import { writeByokSession } from "@/components/billing/byok-session";
import { PromptForm } from "./prompt-form";

const routerPush = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush }),
}));

afterEach(() => {
  routerPush.mockClear();
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
});

function jsonResponse(body: unknown, ok = true, status = ok ? 200 : 402) {
  return {
    ok,
    status,
    json: async () => body,
  };
}

describe("PromptForm scheme A", () => {
  it("shows the prompt and submit control without a model-source picker", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ turnstileSiteKey: "" })),
    );
    render(<PromptForm />);

    expect(screen.getByRole("textbox", { name: "描述你想生成的应用" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "开始生成" })).toBeTruthy();
    expect(screen.queryByText("模型来源")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByText(/平台演示极有限/)).toBeNull();
    expect(screen.queryByRole("button", { name: "改用演示回放" })).toBeNull();
    expect(screen.queryByText(/清除 Cookie/)).toBeNull();
  });

  it("keeps Turnstile near submit only when a platform key would be spent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ turnstileSiteKey: "site-key" })),
    );
    const { unmount } = render(<PromptForm />);
    await waitFor(() => expect(screen.getByTestId("turnstile-widget")).toBeTruthy());
    unmount();

    writeByokSession({ kind: "gemini", apiKey: "gemini-key-123456" });
    render(<PromptForm />);
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThan(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId("turnstile-widget")).toBeNull();
  });

  it("opens settings after the platform demo is refused", async () => {
    window.history.pushState({}, "", "/");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/billing/config")) {
          return jsonResponse({ turnstileSiteKey: "" });
        }
        return jsonResponse(
          {
            code: "demo_exhausted",
            messageZh: "免费演示已用完，请到设置页填写密钥",
            replayAvailable: true,
          },
          false,
          402,
        );
      }),
    );

    render(<PromptForm />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.change(screen.getByRole("textbox", { name: "描述你想生成的应用" }), {
      target: { value: "做一个待办清单" },
    });
    fireEvent.click(screen.getByRole("button", { name: "开始生成" }));

    await waitFor(() => expect(routerPush).toHaveBeenCalledTimes(1));
    expect(routerPush).toHaveBeenCalledWith(`/settings?return=${encodeURIComponent("/")}`);
    const pending = JSON.parse(window.sessionStorage.getItem("atoms.pending.access") ?? "{}") as {
      kind?: string;
      prompt?: string;
      replayAvailable?: boolean;
      apiKey?: string;
    };
    expect(pending).toMatchObject({
      kind: "initial",
      prompt: "做一个待办清单",
      replayAvailable: true,
    });
    expect(pending.apiKey).toBeUndefined();
    expect(screen.queryByLabelText("API Key")).toBeNull();
  });

  it("stays on the form when Turnstile is still required", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/api/billing/config")) {
          return jsonResponse({ turnstileSiteKey: "site-key" });
        }
        return jsonResponse(
          { code: "turnstile_required", messageZh: "请先完成人机验证", replayAvailable: false },
          false,
          403,
        );
      }),
    );
    render(<PromptForm />);
    fireEvent.change(screen.getByRole("textbox", { name: "描述你想生成的应用" }), {
      target: { value: "做一个待办清单" },
    });
    fireEvent.click(screen.getByRole("button", { name: "开始生成" }));

    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("人机验证"));
    expect(routerPush).not.toHaveBeenCalled();
  });

  it("sends a saved session key and opens the workbench", async () => {
    writeByokSession({ kind: "gemini", apiKey: "gemini-key-123456" });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/billing/config")) {
        return jsonResponse({ turnstileSiteKey: "site-key" });
      }
      const headers = new Headers(init?.headers);
      expect(headers.get(BYOK_KEY_HEADER)).toBe("gemini-key-123456");
      return jsonResponse({ projectId: "project-1", runId: "run-1", mode: "gemini" });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<PromptForm />);
    fireEvent.change(screen.getByRole("textbox", { name: "描述你想生成的应用" }), {
      target: { value: "做一个待办清单" },
    });
    fireEvent.click(screen.getByRole("button", { name: "开始生成" }));

    await waitFor(() =>
      expect(routerPush).toHaveBeenCalledWith("/projects/project-1?run=run-1"),
    );
  });
});
