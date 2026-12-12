import {createHash} from "node:crypto";
import {NextResponse} from "next/server";
import {createClient as createSupabaseClient} from "@supabase/supabase-js";
export const runtime="nodejs";export const dynamic="force-dynamic";export const maxDuration=60;
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
export async function OPTIONS(){return new Response(null,{status:204,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Authorization, Content-Type"}});}
export async function POST(request:Request){
 const authorization=request.headers.get("authorization")??"",match=/^Bearer (aura_live_[A-Za-z0-9_-]{40,})$/.exec(authorization);
 if(!match)return json({error:{message:"유효한 Aura API 키가 필요합니다.",type:"authentication_error",code:"invalid_api_key"}},401);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,publishable=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!publishable)return json({error:{message:"API 인증 서버 설정이 누락되었습니다.",type:"server_error"}},503);
 const hash=createHash("sha256").update(match[1]).digest("hex");
 const verifier=createSupabaseClient(url,publishable,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{"x-aura-key-hash":hash}}});
 const {data:validKey,error:verifyError}=await verifier.from("aura_api_keys").select("id").eq("key_hash",hash).maybeSingle();
 if(verifyError||!validKey)return json({error:{message:"API 키가 유효하지 않거나 폐기되었습니다.",type:"authentication_error",code:"invalid_api_key"}},401);
 await verifier.from("aura_api_keys").update({last_used_at:new Date().toISOString()}).eq("key_hash",hash);
 let body:Record<string,unknown>;try{body=await request.json() as Record<string,unknown>;}catch{return json({error:{message:"JSON 요청 본문이 필요합니다.",type:"invalid_request_error"}},400);}
 if(!Array.isArray(body.messages)||body.messages.length<1||body.messages.length>24)return json({error:{message:"messages는 1~24개 항목이어야 합니다.",type:"invalid_request_error"}},400);
 const messages:Array<{role:"system"|"user"|"assistant";content:string}>=[];let total=0;
 for(const item of body.messages){if(!item||typeof item!=="object")return json({error:{message:"메시지 형식이 올바르지 않습니다.",type:"invalid_request_error"}},400);const e=item as Record<string,unknown>;if(!["system","user","assistant"].includes(String(e.role))||typeof e.content!=="string")return json({error:{message:"메시지 role 또는 content가 올바르지 않습니다.",type:"invalid_request_error"}},400);total+=e.content.length;if(e.content.length>12000||total>24000)return json({error:{message:"입력 텍스트가 허용 크기를 초과했습니다.",type:"invalid_request_error"}},413);messages.push({role:e.role as "system"|"user"|"assistant",content:e.content});}
 const endpoint=process.env.AURA_MODEL_API_URL,secret=process.env.AURA_GATEWAY_SECRET;if(!endpoint||!secret)return json({error:{message:"Aura inference service is not configured.",type:"server_error"}},503);
 const base=endpoint.trim().replace(/\/+$/,"").replace(/\/(health|v1\/models)$/,""),target=base.endsWith("/v1/chat/completions")||base.endsWith("/chat/completions")?base:base+"/v1/chat/completions";
 try{const upstream=await fetch(target,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+secret},body:JSON.stringify({model:"aura",messages,max_tokens:Math.min(Math.max(Number(body.max_tokens)||1000,64),1800),temperature:typeof body.temperature==="number"?Math.min(Math.max(body.temperature,0),1.5):0.35,top_p:0.85}),cache:"no-store",signal:AbortSignal.timeout(55000)});
 if(!upstream.ok)return json({error:{message:"Aura 모델 서버에서 답변을 생성하지 못했습니다.",type:"upstream_error"}},upstream.status===429?429:502);
 const payload=await upstream.json() as {choices?:Array<{message?:{content?:unknown}} >},content=payload.choices?.[0]?.message?.content;
 if(typeof content!=="string"||!content.trim())return json({error:{message:"모델이 빈 답변을 반환했습니다.",type:"upstream_error"}},502);
 return json({id:"chatcmpl_"+crypto.randomUUID().replace(/-/g,""),object:"chat.completion",created:Math.floor(Date.now()/1000),model:"aura",choices:[{index:0,message:{role:"assistant",content},finish_reason:"stop"}]});
 }catch(error){const timeout=error instanceof Error&&(error.name==="TimeoutError"||error.name==="AbortError");return json({error:{message:timeout?"Aura API request timed out.":"Could not connect to Aura inference.",type:"server_error"}},502);}
}