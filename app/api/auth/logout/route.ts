import { crossSiteBlocked, json } from "@/lib/api";
import { supabaseForRequest } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const blocked = crossSiteBlocked(request);
  if (blocked) return blocked;
  const supabase = await supabaseForRequest();
  // 이 기기의 세션만 끝낸다. 실패해도 쿠키는 지워지므로 결과는 항상 성공으로 본다.
  await supabase.auth.signOut({ scope: "local" });
  return json({ ok: true });
}
