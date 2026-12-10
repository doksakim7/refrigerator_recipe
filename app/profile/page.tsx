import type { Metadata } from "next";
import ProfileView from "./ProfileView";

export const metadata: Metadata = { title: "프로필 · 냉장고 레시피" };

export default function ProfilePage() {
  return (
    <main className="main narrow">
      <ProfileView />
    </main>
  );
}
