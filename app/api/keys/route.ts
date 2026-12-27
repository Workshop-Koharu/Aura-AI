import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function GET() {
 const supabase=await createClient(); const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return json({error:"로그인이 필요합니다."},401);
 const {data,error}=await supabase.from("aura_api_keys").select("id,name,key_prefix,created_at,last_used_at,revoked_at").eq("user_id",user.id).order("created_at",{ascending:false});
 if(error)return json({error:"API 키 목록을 불러오지 못했습니다."},500); return json({keys:data??[]});
}
export async function POST(request:Request) {
 const supabase=await createClient(); const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return json({error:"로그인이 필요합니다."},401);
 if(user.app_metadata?.aura_role!=="owner" || (process.env.ADMIN_OWNER_EMAIL && user.email?.toLowerCase()!==process.env.ADMIN_OWNER_EMAIL.toLowerCase()))return json({error:"소유자만 API 키를 발급할 수 있습니다."},403);
 let body:{name?:unknown}={}; try{body=await request.json();}catch{return json({error:"요청 형식이 올바르지 않습니다."},400);}
 const name=typeof body.name==="string"?body.name.trim().slice(0,60):"My API key"; if(!name)return json({error:"API 키 이름을 입력해 주세요."},400);
 const key="aura_live_"+randomBytes(32).toString("base64url"), keyHash=createHash("sha256").update(key).digest("hex");
 const {data,error}=await supabase.from("aura_api_keys").insert({user_id:user.id,name,key_prefix:key.slice(0,18),key_hash:keyHash}).select("id,name,key_prefix,created_at,last_used_at,revoked_at").single();
 if(error||!data)return json({error:"API 키를 생성하지 못했습니다."},500); return json({key,record:data},201);
}
export async function DELETE(request:Request) {
 const supabase=await createClient(); const {data:{user},error:authError}=await supabase.auth.getUser();
 if(authError||!user)return json({error:"로그인이 필요합니다."},401);
 let body:{id?:unknown}={}; try{body=await request.json();}catch{return json({error:"요청 형식이 올바르지 않습니다."},400);}
 if(typeof body.id!=="string")return json({error:"키 ID가 올바르지 않습니다."},400);
 const {data,error}=await supabase.from("aura_api_keys").update({revoked_at:new Date().toISOString()}).eq("id",body.id).eq("user_id",user.id).is("revoked_at",null).select("id").maybeSingle();
 if(error)return json({error:"API 키를 폐기하지 못했습니다."},500); if(!data)return json({error:"활성 API 키를 찾을 수 없습니다."},404); return json({success:true});
}