import Link from "next/link";

export default function AuthCodeErrorPage() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <h1 className="text-2xl font-bold text-white">Sign-in failed</h1>
      <p className="mt-3 text-slate-400">
        The authentication link was invalid or expired. Please try signing in again.
      </p>
      <Link
        href="/auth/login"
        className="mt-6 rounded-md bg-amber-500 px-4 py-2 font-medium text-slate-950 hover:bg-amber-400"
      >
        Back to sign in
      </Link>
    </main>
  );
}
