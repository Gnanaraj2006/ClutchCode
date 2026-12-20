import { Suspense } from "react";
import { ProfileView } from "./profile-view";

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return (
    <Suspense fallback={<div className="p-10 text-slate-400">Loading profile...</div>}>
      <ProfileView username={decodeURIComponent(username)} />
    </Suspense>
  );
}
