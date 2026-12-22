import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow: string;
  title: React.ReactNode;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-5", className)}>
      <div className="animate-enter">
        <p className="eyebrow mb-2">{eyebrow}</p>
        <h1 className="text-[26px] font-semibold tracking-[-0.035em] text-ink sm:text-3xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function SectionTitle({
  index,
  title,
  action,
}: {
  index?: string;
  title: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-4">
      <h2 className="flex items-center gap-3 text-sm font-semibold tracking-tight text-ink">
        {index ? <span className="mono text-[11px] text-accent">{index}</span> : null}
        {title}
      </h2>
      {action ? (
        <Link href={action.href} className="inline-flex items-center gap-1 text-xs text-muted transition-colors hover:text-accent">
          {action.label} <ArrowUpRight size={13} />
        </Link>
      ) : null}
    </div>
  );
}

export function Avatar({
  name,
  src,
  size = 32,
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-3 font-mono text-xs font-semibold text-accent",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        (name[0] ?? "?").toUpperCase()
      )}
    </span>
  );
}

export function StatTile({
  label,
  value,
  sub,
  icon,
  tone = "default",
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: React.ReactNode;
  tone?: "default" | "accent" | "positive" | "negative";
}) {
  return (
    <div className="panel animate-enter p-5 transition-colors hover:border-[#333b46]">
      <div className="flex items-start justify-between gap-3">
        <span className="eyebrow">{label}</span>
        {icon ? <span className="text-muted [&>svg]:h-4 [&>svg]:w-4">{icon}</span> : null}
      </div>
      <div
        className={cn(
          "mono mt-4 text-[26px] font-semibold leading-none tracking-[-0.04em]",
          tone === "accent" && "text-accent",
          tone === "positive" && "text-positive",
          tone === "negative" && "text-negative",
        )}
      >
        {value}
      </div>
      {sub ? <p className="mt-2 text-xs text-faint">{sub}</p> : null}
    </div>
  );
}

export function DifficultyBadge({ difficulty }: { difficulty: string }) {
  const tone =
    difficulty === "EASY"
      ? "border-positive/25 bg-positive/10 text-positive"
      : difficulty === "MEDIUM"
        ? "border-signal/25 bg-signal/10 text-signal"
        : "border-negative/25 bg-negative/10 text-negative";
  return (
    <span className={cn("mono inline-flex rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider", tone)}>
      {difficulty}
    </span>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-4 py-10 text-center">
      <p className="text-sm text-muted">{title}</p>
      {hint ? <p className="mt-1 text-xs text-faint">{hint}</p> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-md", className)} aria-hidden="true" />;
}
