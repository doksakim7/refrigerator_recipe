import type { Metadata, Viewport } from "next";
import { SessionProvider } from "@/components/SessionProvider";
import SiteHeader from "@/components/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "냉장고 레시피",
  description: "냉장고 사진으로 재료를 인식하고 레시피를 추천받는 앱",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <SessionProvider>
          <div className="page">
            <SiteHeader />
            {children}
          </div>
        </SessionProvider>
      </body>
    </html>
  );
}
