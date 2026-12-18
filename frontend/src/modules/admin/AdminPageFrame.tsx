import type { ReactNode } from "react";
import { AppShell } from "../../components/layout/AppShell";

export function AdminPageFrame({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <AppShell mode="platform" title={title} description={description}>
      {children}
    </AppShell>
  );
}

export function AdminLoading() {
  return (
    <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
      Loading platform data...
    </div>
  );
}

export function AdminError({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}
