import type { Metadata } from "next";
import MyRecipesView from "./MyRecipesView";

export const metadata: Metadata = { title: "내 레시피 · 냉장고 레시피" };

export default function MyRecipesPage() {
  return (
    <main className="main">
      <MyRecipesView />
    </main>
  );
}
