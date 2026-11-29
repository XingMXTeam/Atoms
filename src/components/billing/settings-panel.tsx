"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import {
  draftCredentials,
  EMPTY_BYOK_DRAFT,
  ModelAccessFields,
  type ByokDraft,
} from "@/components/billing/model-access-fields";
import { readByokSession, writeByokSession } from "@/components/billing/byok-session";
import { readPendingAccess, writePendingAccess } from "@/components/billing/pending-access";

type SettingsPanelProps = {
  returnTo: string | null;
};

type CreateResponse = {
  projectId?: string;
  runId?: string;
  messageZh?: string;
  label?: string;
  mode?: string;
};

export function SettingsPanel({ returnTo }: SettingsPanelProps) {
  const router = useRouter();
  const [draft, setDraft] = useState<ByokDraft>(EMPTY_BYOK_DRAFT);
  const [replayPrompt, setReplayPrompt] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [replaying, setReplaying] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const existing = readByokSession();
      if (existing?.kind === "gemini") {
        setDraft({
          ...EMPTY_BYOK_DRAFT,
          provider: "gemini",
          apiKey: existing.apiKey,
        });
      } else if (existing) {
        setDraft({
          provider: "openai",
          apiKey: existing.apiKey,
          baseUrl: existing.baseUrl,
          model: existing.model,
        });
      }

      const pending = readPendingAccess();
      if (!pending) return;
      if (pending.messageZh) setNotice(pending.messageZh);
      if (pending.replayAvailable && pending.prompt) setReplayPrompt(pending.prompt);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const credentials = draftCredentials(draft);
    if (!credentials) {
      setStatus(null);
      setError(
        "请完整填写你的 API Key。Gemini 只需密钥；OpenAI 兼容接口还需要 Base URL 和模型名。",
      );
      return;
    }

    writeByokSession(credentials);
    setError(null);
    if (returnTo) {
      setSaving(true);
      router.push(returnTo);
      return;
    }
    setStatus("已保存到本次会话。关闭此标签页后需要重新填写。");
  }

  function clearKey() {
    writeByokSession(null);
    setDraft((current) => ({ ...current, apiKey: "" }));
    setError(null);
    setStatus("已清除本次会话中的密钥。");
  }

  async function replay() {
    const prompt = replayPrompt.trim();
    if (!prompt || replaying) return;
    setReplaying(true);
    setError(null);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, useReplay: true }),
      });
      const data = (await response.json()) as CreateResponse;
      if (!response.ok || !data.projectId || !data.runId) {
        setError(data.messageZh ?? "演示回放失败，请稍后重试");
        setReplaying(false);
        return;
      }
      writePendingAccess(null);
      const params = new URLSearchParams({ run: data.runId });
      if (data.label === "演示回放" || data.mode === "replay") {
        params.set("provider", "replay");
      }
      router.push(`/projects/${data.projectId}?${params.toString()}`);
    } catch {
      setError("网络异常，请检查连接后重试");
      setReplaying(false);
    }
  }

  const backHref = returnTo ?? "/";
  const backLabel = returnTo && returnTo !== "/" ? "返回" : "返回首页";

  return (
    <div data-testid="settings-panel" className="flex flex-col gap-8">
      {notice ? (
        <p
          role="status"
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm leading-6 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {notice}
        </p>
      ) : null}

      <form onSubmit={save} className="flex flex-col gap-3">
        <ModelAccessFields
          mode="byok"
          showModeToggle={false}
          draft={draft}
          onDraftChange={setDraft}
        />
        {error ? (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        ) : null}
        {status ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-300" role="status">
            {status}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={clearKey}
            className="atoms-focus-ring text-sm text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-300"
          >
            清除本次密钥
          </button>
          <button
            type="submit"
            disabled={saving}
            className="atoms-focus-ring atoms-btn-press inline-flex shrink-0 items-center justify-center rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs enabled:hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:enabled:hover:bg-white"
          >
            {saving ? "保存中…" : returnTo ? "保存并返回" : "保存密钥"}
          </button>
        </div>
      </form>

      <section className="flex flex-col gap-2 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <h2 className="text-sm font-medium text-zinc-800 dark:text-zinc-200">演示回放</h2>
        <p className="text-xs leading-5 text-zinc-500">
          预录示例，不调用平台模型，也不使用你的密钥。适合演示额度用完、又暂时没有密钥的时候。
        </p>
        <label className="flex flex-col gap-1 text-xs text-zinc-600 dark:text-zinc-400">
          演示回放的需求
          <textarea
            aria-label="演示回放的需求"
            rows={2}
            value={replayPrompt}
            onChange={(event) => setReplayPrompt(event.target.value)}
            placeholder="描述想回放的应用…"
            className="atoms-focus-ring w-full resize-y rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm placeholder:text-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50 dark:placeholder:text-zinc-500"
          />
        </label>
        <button
          type="button"
          onClick={() => void replay()}
          disabled={replaying || replayPrompt.trim().length === 0}
          className="atoms-focus-ring self-start text-sm font-medium text-zinc-700 underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline dark:text-zinc-300"
        >
          {replaying ? "回放中…" : "改用演示回放"}
        </button>
      </section>

      <Link
        href={backHref}
        className="atoms-focus-ring self-start text-sm text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-300"
      >
        {backLabel}
      </Link>
    </div>
  );
}
