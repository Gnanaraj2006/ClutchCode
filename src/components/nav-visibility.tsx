"use client";

import { usePathname } from "next/navigation";

/**
 * Keeps the shared server-rendered nav for every route except the live arena,
 * where a distraction-free full-viewport layout is required.
 */
export function NavVisibility({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/battle/")) return null;
  return <>{children}</>;
}
