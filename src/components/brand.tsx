import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn("brand-mark", className)}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" width={size * 0.68} height={size * 0.68} fill="none">
        <path d="M11.5 7.5 5.5 16l6 8.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" />
        <path d="M20.5 7.5 26.5 16l-6 8.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" />
        <path d="M19.4 5.8 12.6 26.2" stroke="var(--signal)" strokeWidth="2.2" strokeLinecap="square" />
      </svg>
    </span>
  );
}

export function Wordmark({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label="ClutchCode home">
      <BrandMark size={compact ? 28 : 32} />
      <span className="font-mono text-[14px] font-semibold uppercase tracking-[-0.04em] text-ink transition-colors group-hover:text-white">
        Clutch<span className="text-accent">{"//"}</span>Code
      </span>
    </Link>
  );
}
