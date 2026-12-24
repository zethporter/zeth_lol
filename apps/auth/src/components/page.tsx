import type { ReactNode } from "react";

export function Page({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-extrabold tracking-tight">{title}</h1>
      {children}
    </main>
  );
}
