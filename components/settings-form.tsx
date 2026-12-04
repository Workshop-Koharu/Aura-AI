"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
export default function SettingsForm({email,nickname}:{email:string;nickname:string}) {
 const [name,setName]=useState(nickname); const [password,setPassword]=useState(""); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false);
 const save=async()=>{setBusy(true);setMessage("");const supabase=createClient();const {data:{user},error}=await supabase.auth.getUser();if(error||!user){setMessage("로그인이 필요합니다.");setBusy(false);return;} const {error:profileError}=await supabase.from("profiles").upsert({id:user.id,display_name:name.trim(),updated_at:new Date().toISOString()});const {error:metaError}=await supabase.auth.updateUser({data:{nickname:name.trim(),display_name:name.trim()}});if(profileError||metaError){setMessage(profileError?.message||metaError?.message||"저장하지 못했습니다.");}else{setMessage("변경사항을 저장했습니다.");}setBusy(false);};
 const changePassword=async()=>{if(password.length<8){setMessage("비밀번호는 8자 이상이어야 합니다.");return;}setBusy(true);const {error}=await createClient().auth.updateUser({password});setMessage(error?.message||"비밀번호를 변경했습니다.");setPassword("");setBusy(false);};
 return <section className="settings-card"><label>이메일</label><input value={email} readOnly/><label>닉네임</label><input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={20}/><button onClick={()=>void save()} disabled={busy}>프로필 저장</button><hr/><label>새 비밀번호</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="8자 이상"/><button onClick={()=>void changePassword()} disabled={busy}>비밀번호 변경</button>{message&&<p role="status">{message}</p>}</section>;
}
