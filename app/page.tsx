import { Suspense } from "react";
import FridgeApp from "@/components/FridgeApp";
import HomeNotice from "@/components/HomeNotice";

export default function Home() {
  return (
    <>
      <Suspense fallback={null}>
        <HomeNotice />
      </Suspense>
      <FridgeApp />
    </>
  );
}
