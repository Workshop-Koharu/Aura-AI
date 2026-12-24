import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
 const response=NextResponse.next();
 if(!request.nextUrl.pathname.startsWith("/api/"))return response;
 const url=process.env.SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return response;
 const forwarded=request.headers.get("x-forwarded-for");
 const ip=request.headers.get("cf-connecting-ip")||forwarded?.split(",")[0]?.trim();
 const record={
  action:"http.request",
  category:"http",
  method:request.method,
  path:request.nextUrl.pathname,
  ip_address:ip||null,
  user_agent:request.headers.get("user-agent"),
  details:{host:request.headers.get("host"),origin:request.headers.get("origin"),referer:request.headers.get("referer")}
 };
 try{
  await fetch(url.replace(/\/+$/,"")+"/rest/v1/aura_audit_logs",{
   method:"POST",
   headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=minimal"},
   body:JSON.stringify(record),
   cache:"no-store"
  });
 }catch{}
 return response;
}
export const config={matcher:["/api/:path*"]};
