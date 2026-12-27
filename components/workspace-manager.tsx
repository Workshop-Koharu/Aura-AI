"use client";
import { useEffect, useMemo, useState } from "react";
import { Brain, BookOpen, Plug, Plus, Trash2, Power, RefreshCw } from "lucide-react";

type Kind = "memory" | "skill" | "plugin";
type Item = { id: string; kind: Kind; name: string; description: string; content: string; config: Record<string, unknown>; enabled: boolean; created_at: string };
const tabs: Array<{ id: Kind; label: string; icon: typeof Brain; note: string }> = [
  { id: "memory", label: "메모리", icon: Brain, note: "대화에서 계속 참고할 사실과 선호" },
  { id: "skill", label: "스킬", icon: BookOpen, note: "Aura가 특정 작업에 적용할 지침" },
  { id: "plugin", label: "플러그인", icon: Plug, note: "외부 도구의 연결 정보와 사용 설명" }
];
export default function WorkspaceManager() {
  const [kind, setKind] = useState<Kind>("memory");
  const [items, setItems] = useState<Item[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [manifestUrl, setManifestUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const visible = useMemo(() => items.filter(item => item.kind === kind), [items, kind]);
  async function load() {
    setError("");
    const response = await fetch("/api/workspace/items", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "워크스페이스를 불러오지 못했습니다.");
    setItems(data.items || []);
  }
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : "불러오기 실패")); }, []);
  async function generateSkill() {
    if (!name.trim()) { setError("먼저 스킬 이름을 입력해 주세요."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: "Aura AI용 재사용 가능한 스킬 지침을 작성해 주세요. 이름: " + name.trim() + ". 설명: " + description.trim() + ". 실행 조건, 단계별 절차, 품질 기준, 예외 처리, 결과 형식을 포함한 실제 적용 가능한 지침만 작성하세요. 인사말이나 설명은 붙이지 마세요." }], preferences: { language: "한국어", responseLength: "자세히" } }), cache: "no-store" });
      const data = await response.json();
      if (!response.ok || typeof data.content !== "string") throw new Error(data.error || "스킬 초안을 생성하지 못했습니다.");
      setContent(data.content.slice(0, 12000));
      setNotice("AI가 스킬 초안을 작성했습니다. 내용을 검토한 뒤 추가를 눌러 저장하세요.");
    } catch (e) { setError(e instanceof Error ? e.message : "스킬 초안을 생성하지 못했습니다."); }
    finally { setBusy(false); }
  }
  async function create() {
    setBusy(true); setError(""); setNotice("");
    try {
      const config = kind === "plugin" ? { manifestUrl: manifestUrl.trim() } : {};
      const response = await fetch("/api/workspace/items", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, name, description, content, config }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "저장하지 못했습니다.");
      setItems(current => [data.item, ...current]);
      setName(""); setDescription(""); setContent(""); setManifestUrl("");
      setNotice(kind === "plugin" ? "플러그인 연결 정보가 등록되었습니다. 실제 도구 실행 어댑터는 별도 연결이 필요합니다." : "저장했습니다.");
    } catch (e) { setError(e instanceof Error ? e.message : "저장하지 못했습니다."); }
    finally { setBusy(false); }
  }
  async function toggle(item: Item) {
    const response = await fetch("/api/workspace/items", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id, enabled: !item.enabled }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "상태를 변경하지 못했습니다."); return; }
    setItems(current => current.map(x => x.id === item.id ? data.item : x));
  }
  async function remove(item: Item) {
    if (!window.confirm("이 항목을 삭제할까요?")) return;
    const response = await fetch("/api/workspace/items", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: item.id }) });
    const data = await response.json();
    if (!response.ok) { setError(data.error || "삭제하지 못했습니다."); return; }
    setItems(current => current.filter(x => x.id !== item.id));
  }
  const active = tabs.find(tab => tab.id === kind)!;
  return <section className="workspace-manager" id="workspace">
    <div className="workspace-heading"><div><span>PERSONAL WORKSPACE</span><h2>메모리 · 스킬 · 플러그인</h2><p>저장한 메모리와 작업 지침은 로그인한 계정에 연결됩니다.</p></div><button type="button" onClick={() => void load()} aria-label="새로고침"><RefreshCw size={16}/></button></div>
    <div className="workspace-tabs">{tabs.map(tab => <button key={tab.id} type="button" className={kind === tab.id ? "active" : ""} onClick={() => { setKind(tab.id); setError(""); setNotice(""); }}><tab.icon size={16}/>{tab.label}<small>{items.filter(item => item.kind === tab.id).length}</small></button>)}</div>
    <div className="workspace-content">
      <div className="workspace-form">
        <div><strong>{active.label} 추가</strong><p>{active.note}</p></div>
        <label>이름<input value={name} onChange={e => setName(e.target.value)} maxLength={100} placeholder={kind === "memory" ? "예: 선호하는 코드 언어" : kind === "skill" ? "예: 코드 리뷰" : "예: 사내 문서 검색"}/></label>
        <label>설명<input value={description} onChange={e => setDescription(e.target.value)} maxLength={500} placeholder="간단한 설명"/></label>
        {kind === "plugin" ? <label>Manifest URL (HTTPS)<input value={manifestUrl} onChange={e => setManifestUrl(e.target.value)} placeholder="https://example.com/.well-known/ai-plugin.json"/></label> : <label>{kind === "memory" ? "기억할 내용" : "스킬 지침"}<textarea value={content} onChange={e => setContent(e.target.value)} rows={4} maxLength={12000} placeholder={kind === "memory" ? "예: 답변은 한국어로 받고, 예제 코드는 TypeScript를 선호함" : "이 스킬이 언제, 어떤 순서로, 어떤 기준을 따라야 하는지 작성하세요."}/></label>}
        {kind === "skill" && <button type="button" className="workspace-generate" onClick={() => void generateSkill()} disabled={busy || !name.trim()}><BookOpen size={15}/> AI로 스킬 초안 만들기</button>}
        <button type="button" onClick={() => void create()} disabled={busy || !name.trim() || (kind !== "plugin" && !content.trim()) || (kind === "plugin" && !manifestUrl.trim())}><Plus size={16}/>{busy ? "저장 중…" : "추가"}</button>
      </div>
      <div className="workspace-list">
        <div className="workspace-list-title"><strong>저장된 {active.label}</strong><span>{visible.length}개</span></div>
        {visible.length === 0 ? <p className="workspace-empty">아직 등록된 항목이 없습니다.</p> : visible.map(item => <article className="workspace-item" key={item.id}>
          <div className="workspace-item-main"><strong>{item.name}</strong>{item.description && <p>{item.description}</p>}{item.kind === "plugin" && <small>{String(item.config?.manifestUrl || "Manifest URL 없음")}</small>}{item.kind !== "plugin" && <pre>{item.content}</pre>}</div>
          <div className="workspace-item-actions"><button type="button" onClick={() => void toggle(item)} title={item.enabled ? "비활성화" : "활성화"}><Power size={15}/>{item.enabled ? "사용 중" : "꺼짐"}</button><button type="button" onClick={() => void remove(item)} title="삭제"><Trash2 size={15}/></button></div>
        </article>)}
      </div>
    </div>
    {error && <p className="workspace-error" role="alert">{error}</p>}{notice && <p className="workspace-notice" role="status">{notice}</p>}
  </section>;
}
