import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export const runtime = "nodejs";
export const maxDuration = 30;
type Context = { params: Promise<{ id: string }> };
export async function POST(request: Request, context: Context) {
  const supabase = await createClient(); const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({error:"로그인이 필요합니다."},{status:401});
  const {id}=await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({error:"잘못된 대화 ID입니다."},{status:400});
  const {data: owned}=await supabase.from("conversations").select("id,title").eq("id",id).eq("user_id",auth.user.id).maybeSingle();
  if (!owned) return NextResponse.json({error:"대화를 찾을 수 없습니다."},{status:404});
  if (owned.title && owned.title !== "새 대화") return NextResponse.json({title:owned.title});
  const body=await request.json().catch(()=>({}));
  const first=typeof body.firstUserMessage==="string"?body.firstUserMessage.slice(0,2500):"";
  const answer=typeof body.assistantMessage==="string"?body.assistantMessage.slice(0,1200):"";
  const endpoint=process.env.AURA_MODEL_API_URL; const secret=process.env.AURA_GATEWAY_SECRET;
  let title=first.replace(/\s+/g," ").trim().slice(0,32) || "새 대화";
  if(endpoint && secret && first){
    try {
      const url=endpoint.replace(/\/+$/,"").replace(/\/(health|v1\/models)$/ ,"");
      const response=await fetch(url.endsWith("/v1/chat/completions")?url:`${url}/v1/chat/completions`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${secret}`},body:JSON.stringify({model:"aura-korean-1.7b",messages:[{role:"user",content:`다음 대화의 핵심 주제를 한국어 제목 하나로 만들어줘. 8~20자, 따옴표나 설명 없이 제목만 출력해.\n사용자: ${first}\nAI: ${answer}`}],stream:false,max_tokens:40,temperature:0.2}),signal:AbortSignal.timeout(18000),cache:"no-store"});
      if(response.ok){const payload=await response.json();const raw=payload.choices?.[0]?.message?.content; if(typeof raw==="string"){const clean=raw.replace(/[\r\n"'`#]/g,"").trim().slice(0,40);if(clean)title=clean;}}
    }catch(e){console.warn("[conversation-title] model fallback",e instanceof Error?e.message:"unknown");}
  }
  const {error}=await supabase.from("conversations").update({title,updated_at:new Date().toISOString()}).eq("id",id).eq("user_id",auth.user.id).eq("title","새 대화");
  if(error) return NextResponse.json({error:"제목을 저장하지 못했습니다."},{status:500});
  return NextResponse.json({title});
}
