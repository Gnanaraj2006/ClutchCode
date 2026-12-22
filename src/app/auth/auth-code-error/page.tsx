import Link from "next/link";
import { XCircle, ArrowLeft } from "lucide-react";
import { BrandMark } from "@/components/brand";

export default async function AuthCodeErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const reason = typeof error === "string" ? error.slice(0, 240) : null;

  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <BrandMark size={40} />
      <div className="mt-7 flex h-12 w-12 items-center justify-center rounded-xl border border-negative/25 bg-negative/10 text-negative"><XCircle size={22} /></div>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink">Sign-in failed</h1>
      <p className="mt-3 text-sm leading-6 text-muted">
        {reason || "The authentication link was invalid or expired. Please try signing in again."}
      </p>
      <Link href="/auth/login" className="btn btn-primary mt-6"><ArrowLeft size={15} /> Back to sign in</Link>
    </main>
  );
}
