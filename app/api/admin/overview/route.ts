import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { adminAuthRequest,isAdminApiConfigured } from "@/lib/supabase/admin";
import { headers } from "next/headers";
export const dynamic="force-dynamic";
type AuthUser={id:string;email?:string;created_at:string;last_sign_in_at?:string|null;banned_until?:string|null;email_confirmed_at?:string|null;app_metadata?:Record<string,unknown>};
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
async function owner(){
 const supabase=await createClient();const {data:{user},error}=await (supabase.auth as any).getUser();
 const email=(process.env.ADMIN_OWNER_EMAIL||"").trim().toLowerCase();
 if(error||!user||user.app_metadata?.aura_role!=="owner"||(email&&user.email?.toLowerCase()!==email))return {supabase,user:null};
 return {supabase,user};
}
async function audit(supabase:Awaited<ReturnType<typeof createClient>>,user:{id:string;email?:string},action:string,details:Record<string,unknown>){
 const h=await headers();const ip=h.get("x-forwarded-for")?.split(",")[0]?.trim()||h.get("cf-connecting-ip");
 await supabase.from("aura_audit_logs").insert({actor_id:user.id,actor_email:user.email??null,action,category:"admin",ip_address:ip||null,user_agent:h.get("user-agent"),details});
}
export async function GET(){
 const {supabase,user}=await owner();if(!user)return json({error:"관리자 권한이 없습니다."},403);
 if(!isAdminApiConfigured())return json({error:"SUPABASE_SERVICE_ROLE_KEY 환경변수가 설정되지 않았습니다."},503);
 const [list,loginEvents,auditLogs]=await Promise.all([
  adminAuthRequest<{users:AuthUser[]}>("users?page=1&per_page=500"),
  supabase.from("auth_login_events").select("id,user_id,ip_address,user_agent,created_at").order("created_at",{ascending:false}).limit(500),
  supabase.from("aura_audit_logs").select("id,created_at,actor_email,action,category,method,path,status_code,ip_address,user_agent,details").order("created_at",{ascending:false}).limit(500)
 ]);
 if(list.error||!list.data)return json({error:"Auth 사용자 목록 조회 실패"},500);
 if(loginEvents.error||auditLogs.error)return json({error:"로그 조회 실패"},500);
 const users=list.data.users.map((u:AuthUser)=>({id:u.id,email:u.email??null,created_at:u.created_at,last_sign_in_at:u.last_sign_in_at??null,banned_until:u.banned_until??null,role:u.app_metadata?.aura_role??"user",confirmed:!!u.email_confirmed_at}));
 return json({users,loginEvents:loginEvents.data??[],auditLogs:auditLogs.data??[]});
}
export async function POST(request:Request){
 const origin=request.headers.get("origin");
 const fetchSite=request.headers.get("sec-fetch-site");
 if(fetchSite==="cross-site")return json({error:"?? ?? ??? ???? ????."},403);
 if(origin){try{if(new URL(origin).origin!==new URL(request.url).origin)return json({error:"?? ??? ???? ????."},403);}catch{return json({error:"?? ??? ???? ????."},403);}}
 if(!(request.headers.get("content-type")||"").toLowerCase().includes("application/json"))return json({error:"JSON ??? ?????."},415);
 const length=Number(request.headers.get("content-length")||0);
 if(length>16384)return json({error:"?? ??? ?? ???."},413);
 const raw=await request.text();
 if(new TextEncoder().encode(raw).byteLength>16384)return json({error:"?? ??? ?? ???."},413);
 let parsed:unknown;try{parsed=JSON.parse(raw);}catch{return json({error:"JSON ??? ???? ????."},400);}
 const body=parsed as {action?:string;userId?:string;role?:string}|null;
 if(!body||typeof body.userId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.userId))return json({error:"??? ID ??? ???? ????."},400);
 if(!["ban","unban","role","delete"].includes(body.action||""))return json({error:"???? ?? ?????."},400);
 if(body.action==="role"&&!["admin","user"].includes(body.role||""))return json({error:"???? ?? ?????."},400);
 const {supabase,user}=await owner();if(!user)return json({error:"??? ??? ????."},403);
 if(!isAdminApiConfigured())return json({error:"SUPABASE_SERVICE_ROLE_KEY ????? ?????."},503);
 if(body.userId===user.id&&(body.action==="ban"||body.action==="delete"||(body.action==="role"&&body.role!=="admin")))return json({error:"?? ??? ???? ? ??? ??? ? ????."},400);
 let target:AuthUser|null=null;
 const lookup=await adminAuthRequest<{user:AuthUser}>("users/"+encodeURIComponent(body.userId));
 if(!lookup.error&&lookup.data?.user)target=lookup.data.user;
 if(!target){
  for(let page=1;page<=10&&!target;page++){
   const directory=await adminAuthRequest<{users:AuthUser[]}>("users?page="+page+"&per_page=100");
   if(directory.error)break;
   target=(directory.data?.users??[]).find(item=>item.id===body.userId)??null;
   if((directory.data?.users??[]).length<100)break;
  }
 }
 if(!target){
  const notFound=lookup.error?.includes("(404)")??false;
  return json({error:"?? ???? ???? ?????. Supabase Auth ??? ??? ??? ? ??? ??? ???.",code:notFound?"AUTH_USER_NOT_FOUND":"AUTH_LOOKUP_FAILED"},notFound?404:502);
 }
 if(target.app_metadata?.aura_role==="owner")return json({error:"소유자 계정은 변경하거나 삭제할 수 없습니다."},400);
 let result:{data:unknown|null;error:string|null};
 if(body.action==="ban")result=await adminAuthRequest("users/"+encodeURIComponent(body.userId),"PUT",{ban_duration:"876000h"});
 else if(body.action==="unban")result=await adminAuthRequest("users/"+encodeURIComponent(body.userId),"PUT",{ban_duration:"none"});
 else if(body.action==="role"&&(body.role==="admin"||body.role==="user"))result=await adminAuthRequest("users/"+encodeURIComponent(body.userId),"PUT",{app_metadata:{...(target.app_metadata??{}),aura_role:body.role}});
 else if(body.action==="delete")result=await adminAuthRequest("users/"+encodeURIComponent(body.userId),"DELETE");
 else return json({error:"지원하지 않는 작업입니다."},400);
 if(result.error)return json({error:"사용자 관리 작업 실패"},400);
 await audit(supabase,user,"user."+body.action,{targetUserId:body.userId,role:body.role??null});
 return json({success:true});
}

