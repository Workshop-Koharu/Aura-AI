"use client";
import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Camera, Check, ChevronRight, LockKeyhole, Mail, UserRound, ShieldCheck } from "lucide-react";
import Image from "next/image";

export default function SettingsForm({ email, nickname, avatarUrl }: { email: string; nickname: string; avatarUrl: string }) {
  const [name, setName] = useState(nickname);
  const [avatar, setAvatar] = useState(avatarUrl.startsWith("data:") ? "" : avatarUrl);
  const [avatarFile, setAvatarFile] = useState<Blob | null>(null);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const choosePhoto = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setMessage("이미지 파일을 선택해 주세요."); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 256; canvas.height = 256;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const scale = Math.max(256 / img.width, 256 / img.height);
        const width = img.width * scale, height = img.height * scale;
        ctx.drawImage(img, (256 - width) / 2, (256 - height) / 2, width, height);
        canvas.toBlob(blob => {
          if (!blob) return;
          setAvatarFile(blob);
          setAvatar(URL.createObjectURL(blob));
        }, "image/webp", 0.78);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (name.trim().length < 2 || name.trim().length > 20) { setMessage("닉네임은 2~20자로 입력해 주세요."); return; }
    setBusy(true); setMessage("");
    try {
      const supabase = createClient();
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) throw authError ?? new Error("로그인이 필요합니다.");
      let avatarUrlToSave: string | null = avatar && !avatar.startsWith("blob:") && !avatar.startsWith("data:") ? avatar : null;
      if (avatarFile) {
        const path = authData.user.id + "/" + crypto.randomUUID() + ".webp";
        const { error: uploadError } = await supabase.storage.from("avatars").upload(path, avatarFile, { contentType: "image/webp", cacheControl: "31536000" });
        if (uploadError) throw uploadError;
        avatarUrlToSave = supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
      }
      const { error } = await supabase.auth.updateUser({ data: { nickname: name.trim(), display_name: name.trim(), avatar_url: avatarUrlToSave } });
      if (error) throw error;
      setAvatarFile(null); setAvatar(avatarUrlToSave ?? ""); setMessage("프로필을 저장했습니다.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "프로필을 저장하지 못했습니다."); }
    finally { setBusy(false); }
  };

  const changePassword = async () => {
    if (password.length < 8) { setMessage("비밀번호는 8자 이상이어야 합니다."); return; }
    setBusy(true);
    try {
      const { error } = await createClient().auth.updateUser({ password });
      if (error) throw error;
      setMessage("비밀번호를 변경했습니다."); setPassword("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "비밀번호를 변경하지 못했습니다."); }
    finally { setBusy(false); }
  };

  return <div className="settings-content">
    <section className="settings-section" id="profile">
      <div className="settings-section-heading"><div className="settings-section-icon"><UserRound size={18}/></div><div><h2>프로필</h2><p>Aura에서 다른 사람과 대화할 때 표시되는 정보입니다.</p></div></div>
      <div className="settings-card-pro"><div className="avatar-editor">{avatar ? <Image src={avatar} alt="프로필 사진" width={88} height={88} unoptimized/> : <span>{(name || "U").slice(0,1).toUpperCase()}</span>}<button type="button" onClick={()=>fileRef.current?.click()} aria-label="프로필 사진 변경"><Camera size={16}/></button><input ref={fileRef} hidden type="file" accept="image/*" onChange={e=>choosePhoto(e.target.files?.[0])}/></div><div className="avatar-copy"><strong>프로필 사진</strong><span>정사각형 이미지가 자동으로 맞춰집니다.</span><div><button className="subtle-button" onClick={()=>fileRef.current?.click()}>사진 변경</button>{avatar && <button className="text-button" onClick={()=>{setAvatar("");setAvatarFile(null);}}>기본 이미지로</button>}</div></div></div>
      <div className="settings-card-pro field-card"><label htmlFor="nickname">닉네임</label><input id="nickname" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={20} placeholder="표시할 이름"/><small>2~20자 · 대화 화면과 계정 메뉴에 표시됩니다.</small></div>
      <div className="settings-card-pro field-card"><label>이메일 주소</label><div className="readonly-field"><Mail size={17}/><span>{email}</span><span className="verified-tag"><Check size={13}/> 계정 이메일</span></div><small>이메일 주소 변경은 현재 지원하지 않습니다.</small></div>
      <div className="settings-actions"><button className="primary-settings-button" onClick={()=>void save()} disabled={busy}>{busy ? "저장 중…" : "변경사항 저장"}</button></div>
    </section>
    <section className="settings-section" id="security"><div className="settings-section-heading"><div className="settings-section-icon"><ShieldCheck size={18}/></div><div><h2>보안</h2><p>계정 접근을 안전하게 유지하세요.</p></div></div><div className="settings-card-pro field-card"><div className="settings-field-title"><LockKeyhole size={17}/><strong>비밀번호 변경</strong></div><label htmlFor="new-password">새 비밀번호</label><input id="new-password" type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="새 비밀번호 (8자 이상)"/><small>변경 후 다음 로그인부터 새 비밀번호를 사용합니다.</small><div className="settings-actions"><button className="secondary-settings-button" onClick={()=>void changePassword()} disabled={busy}>비밀번호 업데이트 <ChevronRight size={15}/></button></div></div></section>
    <section className="settings-section" id="preferences"><div className="settings-section-heading"><div className="settings-section-icon"><UserRound size={18}/></div><div><h2>환경 설정</h2><p>서비스 및 계정 관련 문서를 확인할 수 있습니다.</p></div></div><a className="settings-link-row" href="/privacy"><span>개인정보 처리방침</span><ChevronRight size={17}/></a><a className="settings-link-row" href="/terms"><span>서비스 이용약관</span><ChevronRight size={17}/></a></section>
    {message && <p className="settings-feedback" role="status">{message}</p>}
  </div>;
}
