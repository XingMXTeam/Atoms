import type { Metadata } from "next";
import { SettingsPanel } from "@/components/billing/settings-panel";
import { safeReturnPath } from "@/components/billing/pending-access";

export const metadata: Metadata = {
  title: "模型设置 · Atoms Studio",
  robots: { index: false, follow: false },
};

type SettingsPageProps = {
  searchParams: Promise<{ return?: string | string[] }>;
};

function firstQuery(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const query = await searchParams;
  const returnTo = safeReturnPath(firstQuery(query.return));

  return (
    <main className="mx-auto flex w-full max-w-xl min-w-0 flex-1 flex-col gap-8 px-4 py-16 sm:px-6">
      <div>
        <p className="text-sm font-medium tracking-wide text-zinc-500 dark:text-zinc-400">
          Atoms Studio
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          模型设置
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          密钥只保存在本次浏览器会话中，不会写入数据库、Cookie 或日志。平台演示仍是默认生成路径；额度用完后的生成，以及「继续」和后续修改，使用这里填写的密钥。
        </p>
      </div>
      <SettingsPanel returnTo={returnTo} />
    </main>
  );
}
