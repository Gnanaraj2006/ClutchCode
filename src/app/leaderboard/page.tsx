import { Suspense } from "react";
import { LeaderboardTable } from "./leaderboard-table";
import { PageHeader, Skeleton } from "@/components/ui";

export default function LeaderboardPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-5 pb-16 pt-10 sm:px-8">
      <PageHeader
        eyebrow="Rankings / season standings"
        title="The ladder."
        description="Rated 1v1 and 2v2 standings. Win, solve fast, and move up."
        actions={<span className="mono hidden rounded-md border border-line bg-surface-2 px-3 py-2 text-[10px] text-faint lg:inline-flex">TOP 100 · ELO</span>}
      />
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
          <LeaderboardTable />
        </Suspense>
      </div>
    </main>
  );
}
