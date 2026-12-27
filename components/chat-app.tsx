"use client";

import Image from "next/image";
import Link from "next/link";
import { Children, isValidElement, FormEvent, KeyboardEvent, ReactNode, useCallback, useEffect, useRef, useState, DragEvent } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import {
  ArrowUp, LogIn, LogOut, MessageSquare, Plus, Trash2, Pencil, PanelLeftClose,
  PanelLeftOpen, LoaderCircle, UserRound, X, FileText, Image as ImageIcon, Music2,
  File as FileIcon, Copy, Check, Brain, UploadCloud, Globe2, ExternalLink
} from "lucide-react";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import type { ChatMessage, ConversationSummary } from "@/lib/chat/types";

async function prepareImage(file: File): Promise<{ data: string; mimeType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("이미지를 준비하지 못했어요.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("이미지 변환 실패")), "image/png"));
  if (blob.size > 650_000) throw new Error("이미지 용량을 줄인 뒤 다시 첨부해 주세요.");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { data: btoa(binary), mimeType: "image/png" };
}

type Props = { user: { id: string; email: string | null; nickname: string; avatarUrl: string | null } | null };
type Attachment = { id: string; file: File; name: string; kind: "image" | "text" | "file"; preview?: string; extracted?: string; status: "ready" | "processing" | "error" };
function newMessage(role: ChatMessage["role"], content: string): ChatMessage {
  return { id: crypto.randomUUID(), role, content, created_at: new Date().toISOString() };
}
function restoreMessageSources(message: ChatMessage): ChatMessage {
  const cleanLegacyImageStatus = (value: string) => value
    .replace(/(?:^|\r?\n)\[첨부 파일(?::[^\]]+)?\]\s*이미지 첨부됨\s*[—–-]\s*Aura가 이미지 자체를 분석합니다\.?/g, "")
    .replace(/(?:^|\r?\n)이미지 첨부됨\s*[—–-]\s*Aura가 이미지 자체를 분석합니다\.?/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const baseContent = cleanLegacyImageStatus(message.content);
  const match = /<!--AURA_SOURCES:([A-Za-z0-9+/=]+)-->\s*$/.exec(baseContent);
  if (!match) return baseContent === message.content ? message : { ...message, content: baseContent };
  try {
    const bytes = Uint8Array.from(atob(match[1]), character => character.charCodeAt(0));
    const sources = JSON.parse(new TextDecoder().decode(bytes)) as NonNullable<ChatMessage["sources"]>;
    const content = baseContent.slice(0, match.index).replace(/(?:\\n|\r?\n)+$/g, "").trimEnd();
    return { ...message, content, sources };
  } catch {
    return { ...message, content: baseContent.replace(/(?:\\n|\r?\n)*<!--AURA_SOURCES:[A-Za-z0-9+/=]+-->\s*$/, "").trimEnd() };
  }
}
type VisualDatum = { label?: string; value?: number; detail?: string; color?: string };
type VisualPayload = { title?: string; subtitle?: string; unit?: string; items?: VisualDatum[]; steps?: Array<{ title: string; detail?: string; status?: string }>; columns?: string[]; rows?: string[][] };
function AuraVisual({ kind, raw }: { kind: string; raw: string }) {
  let data: VisualPayload;
  try { data = JSON.parse(raw) as VisualPayload; } catch { return <pre>{raw}</pre>; }
  const items = Array.isArray(data.items) ? data.items.slice(0, 12) : [];
  const max = Math.max(1, ...items.map(item => Number(item.value) || 0));
  if (kind === "aura-stats") return <section className="aura-visual"><header><strong>{data.title || "핵심 지표"}</strong>{data.subtitle && <small>{data.subtitle}</small>}</header><div className="aura-stat-grid">{items.map((item,i)=><article key={i}><small>{item.label || "항목"}</small><strong>{Number(item.value ?? 0).toLocaleString("ko-KR")}{data.unit || ""}</strong>{item.detail && <span>{item.detail}</span>}</article>)}</div></section>;
  if (kind === "aura-chart") return <section className="aura-visual"><header><strong>{data.title || "데이터 시각화"}</strong>{data.subtitle && <small>{data.subtitle}</small>}</header><div className="aura-chart">{items.map((item,i)=><div className="aura-chart-row" key={i}><span>{item.label || "항목 " + (i+1)}</span><div><i style={{width:Math.max(1,(Number(item.value)||0)/max*100)+"%",background:item.color || undefined}}/></div><b>{Number(item.value ?? 0).toLocaleString("ko-KR")}{data.unit || ""}</b></div>)}</div></section>;
  if (kind === "aura-timeline" || kind === "aura-flow") return <section className="aura-visual"><header><strong>{data.title || (kind === "aura-flow" ? "흐름도" : "타임라인")}</strong>{data.subtitle && <small>{data.subtitle}</small>}</header><ol className={kind === "aura-flow" ? "aura-flow-list" : "aura-timeline-list"}>{(data.steps || []).slice(0,12).map((step,i)=><li key={i}><span className="aura-step-index">{i+1}</span><div><strong>{step.title}</strong>{step.detail && <p>{step.detail}</p>}</div>{step.status && <small>{step.status}</small>}</li>)}</ol></section>;
  if (kind === "aura-cards") return <section className="aura-visual"><header><strong>{data.title || "요점 정리"}</strong>{data.subtitle && <small>{data.subtitle}</small>}</header><div className="aura-visual-cards">{items.map((item,i)=><article key={i}><strong>{item.label || "항목"}</strong><p>{item.detail || String(item.value ?? "")}</p></article>)}</div></section>;
  return <section className="aura-visual"><header><strong>{data.title || "구조화된 데이터"}</strong></header><div className="aura-visual-table-wrap"><table><thead><tr>{(data.columns || []).slice(0,8).map((c,i)=><th key={i}>{c}</th>)}</tr></thead><tbody>{(data.rows || []).slice(0,30).map((row,i)=><tr key={i}>{row.slice(0,8).map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table></div></section>;
}
function reactNodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(reactNodeText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return reactNodeText(node.props.children);
  return "";
}
function CodePre({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const child = Children.toArray(children).find(isValidElement<{ children?: ReactNode; className?: string }>);
  const className = isValidElement<{ className?: string }>(child) ? child.props.className || "" : "";
  const text = reactNodeText(children);
  let visualKind = /language-(aura-(?:chart|stats|timeline|flow|cards|table)|json)/.exec(className)?.[1];
  if (visualKind === "json") {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const declared = String(parsed.visualization || parsed.type || parsed.kind || "");
      if (/chart|그래프|차트/i.test(declared)) visualKind = "aura-chart";
      else if (/stats|metric|지표/i.test(declared)) visualKind = "aura-stats";
      else if (/timeline|시간순|타임라인/i.test(declared)) visualKind = "aura-timeline";
      else if (/flow|흐름도|process/i.test(declared)) visualKind = "aura-flow";
      else if (/card|카드/i.test(declared)) visualKind = "aura-cards";
      else if (/table|표/i.test(declared)) visualKind = "aura-table";
      else if (Array.isArray(parsed.steps)) visualKind = "aura-timeline";
      else if (Array.isArray(parsed.columns) && Array.isArray(parsed.rows)) visualKind = "aura-table";
      else if (Array.isArray(parsed.items) && parsed.items.some(item => item && typeof item === "object" && "value" in item)) visualKind = "aura-chart";
      else if (Array.isArray(parsed.items) && parsed.items.some(item => item && typeof item === "object" && "detail" in item)) visualKind = "aura-cards";
    } catch { /* ordinary JSON remains a code block */ }
  }
  if (visualKind && visualKind !== "json") return <AuraVisual kind={visualKind} raw={text}/>;
  return <div className="markdown-code-wrap"><div className="markdown-code-toolbar"><span>코드</span><button type="button" onClick={() => { void navigator.clipboard.writeText(String(text)); setCopied(true); window.setTimeout(() => setCopied(false), 1400); }}>{copied ? <Check size={13}/> : <Copy size={13}/>} {copied ? "복사됨" : "복사"}</button></div><pre>{children}</pre></div>;
}

export default function ChatApp({ user }: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [notice, setNotice] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renameTitle, setRenameTitle] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [creativeMode, setCreativeMode] = useState<"image" | "music" | null>(null);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [dragging, setDragging] = useState(false);
  const [reasoningMode, setReasoningMode] = useState(false);
  const [webSearch, setWebSearch] = useState(false);  const [modesLoaded, setModesLoaded] = useState(false);
  const [uiPreferences, setUiPreferences] = useState<Record<string, string | boolean>>({});
  const [sourcePanel, setSourcePanel] = useState<{ sources: NonNullable<ChatMessage["sources"]>; selectedId?: number } | null>(null);
  const [reasoningPanel, setReasoningPanel] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const refreshHistory = useCallback(async () => {
    if (!user) return;
    try {
      const response = await fetch("/api/conversations", { cache: "no-store" });
      if (!response.ok) throw new Error("대화 목록을 불러오지 못했어요.");
      const data = await response.json() as { conversations?: ConversationSummary[] };
      setConversations(data.conversations ?? []);
    } catch { setNotice("대화 목록을 불러오지 못했어요."); }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (user) void refreshHistory(); }, [user, refreshHistory]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("aura.ai.preferences.v1") || "{}") as Record<string, string | boolean>;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setUiPreferences(saved);
      const theme = saved.theme === "라이트" ? "light" : saved.theme === "시스템 설정 따르기" ? "system" : "dark";
      document.documentElement.dataset.auraTheme = theme;
      document.documentElement.style.colorScheme = theme === "light" ? "light" : "dark";
    } catch { /* use default appearance */ }
  }, []);
  useEffect(() => {
    try {
      const savedModes = JSON.parse(localStorage.getItem("aura.ai.modes.v1") || "{}") as Record<string, unknown>;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReasoningMode(savedModes.reasoningMode !== false);
      setWebSearch(savedModes.webSearch === true);
    } catch { /* keep defaults */ }
    setModesLoaded(true);
  }, []);
  useEffect(() => {
    if (modesLoaded) localStorage.setItem("aura.ai.modes.v1", JSON.stringify({ reasoningMode, webSearch }));
  }, [modesLoaded, reasoningMode, webSearch]);

  useEffect(() => {
    if (uiPreferences.smoothScroll !== false) bottomRef.current?.scrollIntoView({ behavior: uiPreferences.reduceMotion === true ? "auto" : "smooth", block: "end" });
  }, [messages, loading, uiPreferences]);

  useEffect(() => {
    const element = inputRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = Math.min(element.scrollHeight, 220) + "px";
  }, [input]);

  useEffect(() => { if (sourcePanel?.selectedId) document.getElementById(`aura-source-${sourcePanel.selectedId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [sourcePanel]);

  const startNewChat = () => {
    attachments.forEach(item => { if (item.preview) URL.revokeObjectURL(item.preview); });
    setMessages([]); setConversationId(null); setNotice(""); setAttachments([]);
    router.replace("/"); inputRef.current?.focus();
  };

  const openConversation = async (id: string) => {
    setLoading(true); setNotice("");
    try {
      const response = await fetch(`/api/conversations/${encodeURIComponent(id)}`, { cache: "no-store" });
      const data = await response.json() as { messages?: ChatMessage[]; error?: string };
      if (!response.ok) throw new Error(data.error || "대화를 불러오지 못했어요.");
      setConversationId(id); router.push(`/?id=${encodeURIComponent(id)}`); setMessages((data.messages ?? []).map(restoreMessageSources));
    } catch (error) { setNotice(error instanceof Error ? error.message : "대화를 불러오지 못했어요."); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    if (!user) return;
    const id = new URLSearchParams(window.location.search).get("id");
    if (id && id !== conversationId && /^[0-9a-f-]{36}$/i.test(id)) queueMicrotask(() => void openConversation(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const addFiles = async (files: FileList | File[]) => {
    const remainingSlots = Math.max(0, 8 - attachments.length);
    if (remainingSlots === 0) { setNotice("첨부 파일은 한 번에 최대 8개까지 추가할 수 있어요."); return; }
    const selected = Array.from(files).slice(0, remainingSlots);
    let queuedBytes = attachments.reduce((sum, item) => sum + item.file.size, 0);
    for (const file of selected) {
      if (file.size > 5 * 1024 * 1024 || queuedBytes + file.size > 15 * 1024 * 1024) { setNotice("파일당 5MB, 전체 첨부 15MB까지 지원합니다."); continue; }
      queuedBytes += file.size;
      const id = crypto.randomUUID();
      const isImage = file.type.startsWith("image/");
      const isText = file.type.startsWith("text/") || /\.(txt|md|json|csv|log|py|js|ts|tsx|jsx|html|css|sql)$/i.test(file.name);
      if (!isImage && !isText) { setNotice("이 파일 형식은 지원하지 않습니다. 이미지 또는 텍스트 파일을 선택해 주세요."); continue; }
      const item: Attachment = { id, file, name: file.name, kind: isImage ? "image" : "text", preview: isImage ? URL.createObjectURL(file) : undefined, status: "processing" };
      setAttachments(current => [...current, item]);
      try {
        let extracted = "";
        if (isText) extracted = (await file.text()).slice(0, 24000);
        // Image bytes are sent separately; do not inject attachment-status text into the chat.
        setAttachments(current => current.map(a => a.id === id ? { ...a, extracted, status: "ready" } : a));
      } catch {
        setAttachments(current => current.map(a => a.id === id ? { ...a, status: "error" } : a));
      }
    }
  };

  const removeAttachment = (id: string) => setAttachments(current => {
    const item = current.find(a => a.id === id);
    if (item?.preview) URL.revokeObjectURL(item.preview);
    return current.filter(a => a.id !== id);
  });

  const sendCreative = async (type: "image" | "music", prompt: string) => {
    const submittedMessage = newMessage("user", prompt);
    setMessages(current => [...current, submittedMessage]);
    setInput("");
    setCreativeMode(null);
    setLoading(true);
    setLoadingMessage(type === "image" ? "이미지를 생성하고 있어요…" : "음악을 생성하고 있어요…");
    setNotice("");
    setToolsOpen(false);
    if (inputRef.current) inputRef.current.style.height = "auto";
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, prompt, instrumental: true }),
        cache: "no-store"
      });
      const data = await response.json() as { image?: string; mimeType?: string; audio?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "미디어를 생성하지 못했어요.");
      const assistantContent = type === "image"
        ? "![Aura AI 생성 이미지](data:" + (data.mimeType || "image/jpeg") + ";base64," + data.image + ")"
        : "[생성된 음악 재생하기](" + data.audio + ")";
      const finalizeResponse = await fetch("/api/chat/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, userMessage: prompt, content: assistantContent, sources: [], saveHistory: uiPreferences.saveHistory !== false }),
        cache: "no-store"
      });
      let nextConversationId = conversationId;
      let persistenceWarning = Boolean(user) && !finalizeResponse.ok;
      if (finalizeResponse.ok) {
        const finalized = await finalizeResponse.json() as { conversationId?: string | null; persistenceWarning?: boolean };
        nextConversationId = finalized.conversationId ?? conversationId;
        persistenceWarning = Boolean(finalized.persistenceWarning);
      }
      if (nextConversationId) {
        setConversationId(nextConversationId);
        router.replace("/?id=" + encodeURIComponent(nextConversationId));
        if (!conversationId) void fetch("/api/conversations/" + encodeURIComponent(nextConversationId) + "/title", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ firstUserMessage: prompt, assistantMessage: type === "image" ? "이미지 생성" : "음악 생성" }),
          cache: "no-store"
        }).then(() => refreshHistory()).catch(() => undefined);
      }
      setMessages(current => [...current, newMessage("assistant", assistantContent)]);
      if (persistenceWarning) setNotice("생성은 완료됐지만 대화 기록을 저장하지 못했어요.");
      if (user) void refreshHistory();
    } catch (error) {
      setMessages(current => current.filter(item => item.id !== submittedMessage.id));
      setInput(prompt);
      setNotice(error instanceof Error ? error.message : "미디어 생성에 실패했어요.");
    } finally {
      setLoading(false);
      setLoadingMessage("");
      inputRef.current?.focus();
    }
  };

  const sendMessage = async (event?: FormEvent) => {
    event?.preventDefault();
    const prompt = input.trim();
    if ((!prompt && !attachments.length) || loading) return;
    if (creativeMode) {
      if (!prompt) { setNotice("생성할 내용을 입력해 주세요."); return; }
      if (attachments.length) { setNotice("이미지·음악 생성 모드에서는 첨부 파일을 먼저 제거해 주세요."); return; }
      await sendCreative(creativeMode, prompt);
      return;
    }
    if (attachments.some(a => a.status === "processing")) { setNotice("파일 분석이 끝날 때까지 기다려 주세요."); return; }
    const attachmentContext = attachments.filter(a => a.kind !== "image").map(a => "[첨부 파일" + (uiPreferences.fileNames === false ? "" : ": " + a.name) + "]\n" + (uiPreferences.fileContext === false ? "파일 내용 참고가 꺼져 있습니다." : (a.extracted || "텍스트를 추출하지 못했습니다."))).join("\n\n");
    const content = [prompt.slice(0, 12000) || (attachments.some(a => a.kind === "image") ? "첨부한 이미지를 분석하고 설명해 주세요." : ""), attachmentContext.slice(0, 3500)].filter(Boolean).join("\n\n").slice(0, 14000);
    let imageInputs: Array<{ data: string; mimeType: string }> = [];
    try {
      imageInputs = await Promise.all(attachments.filter(item => item.kind === "image").map(item => prepareImage(item.file)));
      if (imageInputs.reduce((sum, image) => sum + image.data.length, 0) > 1_900_000) throw new Error("이미지 전체 용량이 커요. 이미지 수를 줄여 주세요.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "이미지를 준비하지 못했어요.");
      return;
    }
    const submittedMessage = newMessage("user", content);
    submittedMessage.imagePreviews = imageInputs.map(image => "data:image/png;base64," + image.data);
    const nextMessages = [...messages, submittedMessage];
    let contextBudget = 16_000;
    const compactMessages: Array<{ role: ChatMessage["role"]; content: string }> = [];
    for (const item of nextMessages.slice(-24).reverse()) {
      if (contextBudget <= 0) break;
      const text = item.content.slice(-contextBudget);
      compactMessages.push({ role: item.role, content: text });
      contextBudget -= text.length;
    }
    compactMessages.reverse();
    setMessages(nextMessages); setInput(uiPreferences.clearDraft === false ? prompt : ""); if (inputRef.current) inputRef.current.style.height = "auto"; setAttachments([]); setLoading(true); setLoadingMessage(imageInputs.length ? "이미지를 분석하고 있어요. 이미지 복잡도에 따라 시간이 걸릴 수 있어요." : "답변을 작성하고 있어요…"); setNotice(""); setToolsOpen(false);
    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ messages: compactMessages, images: imageInputs, conversationId, reasoningMode, webSearch, customInstructions: localStorage.getItem("aura.ai.custom-instructions.v1") || "", preferences: (() => { try { return JSON.parse(localStorage.getItem("aura.ai.preferences.v1") || "{}"); } catch { return {}; } })() }),
        cache: "no-store"
      });
      const responseBody = await response.text();
      let data: { jobId?: string; content?: string; image?: string; reasoningSummary?: string; conversationId?: string | null; persistenceWarning?: boolean; sources?: NonNullable<ChatMessage["sources"]>; webSearchAttempted?: boolean; error?: string } = {};
      try { data = JSON.parse(responseBody) as typeof data; }
      catch {
        if (response.status === 504 || response.status === 524) throw new Error("AI 답변 시간이 초과됐어요. 질문을 조금 짧게 하거나 이미지 수를 줄여 다시 시도해 주세요. 입력 내용과 첨부 파일은 유지했어요.");
        throw new Error("서버 응답을 읽지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
      if (!response.ok || (!data.jobId && !data.content)) throw new Error(data.error || "AI 작업을 시작하지 못했어요.");
      if (data.jobId) {
        while (true) {
          await new Promise(resolve => window.setTimeout(resolve, 1400));
          const statusResponse = await fetch("/api/chat/status?jobId=" + encodeURIComponent(data.jobId!), { cache: "no-store" });
          const statusData = await statusResponse.json() as { status?: string; content?: string; reasoningSummary?: string; error?: string };
          if (!statusResponse.ok) throw new Error(statusData.error || "AI 작업 상태를 확인하지 못했어요.");
          if (statusData.status === "error") throw new Error(statusData.error || "AI 답변을 생성하지 못했어요.");
          if (statusData.status === "completed" && statusData.content) {
            data.content = statusData.content;
            data.reasoningSummary = statusData.reasoningSummary;
            break;
          }
        }
      }
      if (!data.content) throw new Error("AI 서버가 빈 답변을 반환했습니다.");
      const finalizeResponse = await fetch("/api/chat/finalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, userMessage: content, content: data.content, sources: data.sources ?? [], saveHistory: uiPreferences.saveHistory !== false }),
        cache: "no-store"
      });
      if (finalizeResponse.ok) {
        const finalized = await finalizeResponse.json() as { conversationId?: string | null; persistenceWarning?: boolean };
        data.conversationId = finalized.conversationId ?? conversationId;
        data.persistenceWarning = finalized.persistenceWarning;
      } else {
        data.persistenceWarning = Boolean(user);
      }
      if (data.conversationId) {
        setConversationId(data.conversationId); router.replace(`/?id=${encodeURIComponent(data.conversationId)}`);
        if (!conversationId) void fetch(`/api/conversations/${encodeURIComponent(data.conversationId)}/title`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ firstUserMessage: prompt || "첨부 파일 분석", assistantMessage: data.content }), cache: "no-store" }).then(() => refreshHistory()).catch(() => setNotice("대화 제목을 자동 생성하지 못했어요."));
      }
      attachments.forEach(item => { if (item.preview) URL.revokeObjectURL(item.preview); });
      const assistantMessage = newMessage("assistant", data.content!);
      assistantMessage.sources = data.sources ?? [];
      assistantMessage.reasoningSummary = data.reasoningSummary || undefined;
      setMessages(current => [...current, assistantMessage]);
      if (data.persistenceWarning) setNotice("답변은 생성됐지만 대화 기록을 저장하지 못했어요.");
      else if (data.webSearchAttempted && !data.sources?.length) setNotice("최신 검색 결과를 가져오지 못했어요. 이번 답변은 웹 출처 없이 작성됐어요.");
      if (user) void refreshHistory();
    } catch (error) {
      setMessages(current => current.filter(item => item.id !== submittedMessage.id));
      setInput(prompt);
      setAttachments(attachments);
      setNotice(error instanceof Error ? error.message : "연결에 실패했어요. 잠시 후 다시 시도해 주세요.");
    }
    finally { setLoading(false); setLoadingMessage(""); inputRef.current?.focus(); }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); }
  };
  const onDrop = (event: DragEvent<HTMLDivElement>) => { event.preventDefault(); setDragging(false); if (event.dataTransfer.files.length) void addFiles(event.dataTransfer.files); };
  const beginRenameConversation = (item: ConversationSummary) => { setRenameTarget(item.id); setRenameTitle(item.title || ""); };
  const saveConversationTitle = async () => {
    if (!renameTarget || !renameTitle.trim()) return;
    setRenameBusy(true);
    try {
      const response = await fetch("/api/conversations/" + encodeURIComponent(renameTarget) + "/title", { method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify({title:renameTitle.trim()}), cache:"no-store" });
      const result = await response.json() as {title?:string;error?:string};
      if (!response.ok) throw new Error(result.error || "대화 제목을 저장하지 못했습니다.");
      setConversations(items => items.map(item => item.id===renameTarget ? {...item,title:result.title || renameTitle.trim()} : item));
      setRenameTarget(null);
    } catch(error) { setNotice(error instanceof Error ? error.message : "대화 제목을 저장하지 못했습니다."); }
    finally { setRenameBusy(false); }
  };
  const deleteConversation = async (id: string) => {
    if (uiPreferences.confirmDelete !== false && !window.confirm("이 대화를 삭제할까요?")) return;
    const response = await fetch(`/api/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!response.ok) { setNotice("대화를 삭제하지 못했어요."); return; }
    if (conversationId === id) { setMessages([]); setConversationId(null); router.replace("/"); }
    await refreshHistory();
  };
  const signOut = async () => { await createSupabaseClient().auth.signOut(); router.refresh(); };

  return (
    <>
    <main className={"app-frame " + (sidebarOpen ? "" : "sidebar-collapsed") + " " +
      (uiPreferences.compactMessages === true ? "aura-compact " : "") +
      (uiPreferences.highContrast === true ? "aura-high-contrast " : "") +
      (uiPreferences.reduceMotion === true ? "aura-reduce-motion " : "") +
      (uiPreferences.fontSize === "작게" ? "aura-font-small" : uiPreferences.fontSize === "크게" ? "aura-font-large" : "") + " " +
      (uiPreferences.wideTables === false ? "aura-narrow-tables" : "")}>
      <aside className="sidebar">
        <div className="sidebar-top"><Link href="/" className="brand"><Image src="/aura-mark.png" alt="Aura" width={34} height={34} priority/><span>Aura</span></Link><button className="icon-button sidebar-toggle" onClick={() => setSidebarOpen(false)} aria-label="사이드바 닫기"><PanelLeftClose size={18}/></button></div>
        <button className="new-chat-button" onClick={startNewChat}><Plus size={17}/> 새 대화</button>
        <div className="history-heading">최근 대화</div>
        <div className="history-list">{user ? conversations.map(item => <div className={`history-item ${conversationId === item.id ? "active" : ""}`} key={item.id}><button onClick={() => void openConversation(item.id)} title={item.title}><MessageSquare size={15}/><span>{item.title || "새 대화"}</span></button><button className="history-delete" onClick={() => beginRenameConversation(item)} aria-label="대화 이름 변경" title="대화 제목"><Pencil size={14}/></button><button className="history-delete" onClick={() => void deleteConversation(item.id)} aria-label="대화 삭제"><Trash2 size={14}/></button></div>) : <p className="history-empty">로그인하면 대화 기록을 계정에 저장할 수 있어요.</p>}</div>
        <div className="sidebar-bottom"><Link className="account-action" href="/studio">Aura Studio · 문서 / 코드 / 캔버스</Link><Link className="account-action" href="/docs">API 개발자 문서</Link><Link className="account-action" href="/api-keys">API 키 관리</Link>{user ? <div className="profile-menu-wrap"><button className="profile-trigger" onClick={() => setProfileOpen(v => !v)} aria-expanded={profileOpen}>{user.avatarUrl ? <Image src={user.avatarUrl} alt="" width={34} height={34} unoptimized className="profile-avatar"/> : <span className="profile-avatar profile-initial">{(user.nickname || "U").slice(0,1).toUpperCase()}</span>}<span className="profile-trigger-copy"><strong>{user.nickname || "사용자"}</strong><small>{user.email}</small></span><span className="profile-chevron">⌃</span></button>{profileOpen && <div className="profile-popover"><div className="profile-popover-head"><strong>{user.nickname || "사용자"}</strong><small>{user.email}</small></div><Link className="account-action" href="/settings"><UserRound size={16}/> 설정</Link><button className="account-action" onClick={() => void signOut()}><LogOut size={16}/> 로그아웃</button></div>}</div> : <Link className="account-action login-action" href="/login"><LogIn size={16}/> 로그인</Link>}<nav className="creator-label"><Link href="/privacy">개인정보 처리방침</Link> · <Link href="/terms">이용약관</Link><br/>KCS - Koharu Coding Server</nav></div>
      </aside>

      <section className="chat-panel">
        <header className="chat-topbar"><div className="topbar-left">{!sidebarOpen && <button className="icon-button" onClick={() => setSidebarOpen(true)} aria-label="사이드바 열기"><PanelLeftOpen size={18}/></button>}<span className="model-name"><span className="status-dot"/> Aura <span className="model-version">한국어 AI</span></span></div><div className="topbar-right">{reasoningMode && <span className="reasoning-active"><Brain size={14}/> 추론 요약 켜짐</span>}{webSearch && <span className="reasoning-active"><Globe2 size={14}/> 웹 검색 켜짐</span>}{!user && <Link className="topbar-login" href="/login">로그인 <LogIn size={15}/></Link>}</div></header>
        <div className={`conversation-scroll ${dragging ? "drop-active" : ""}`} onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }} onDrop={onDrop}>
          {dragging && <div className="drop-overlay"><UploadCloud size={30}/><strong>파일을 여기에 놓으세요</strong><span>이미지, 텍스트, 코드 파일</span></div>}
          {messages.length === 0 ? <div className="welcome"><div className="welcome-mark"><Image src="/aura-mark.png" alt="" width={54} height={54} priority/></div><span className="eyebrow">A NEW KIND OF CONVERSATION</span><h1>무엇이든 물어보세요.</h1><p>Aura가 생각을 정리하고, 배우고, 만드는 일을 함께할게요.</p><div className="prompt-grid">{[["아이디어 정리","새 프로젝트 아이디어를 같이 구체화해 줘"],["코드 도움","복잡한 코드를 단계별로 설명해 줘"],["이미지·문서 분석","첨부한 이미지에서 글자를 읽고 내용을 정리해 줘"]].map(([title,prompt])=><button className="prompt-card" key={title} onClick={() => setInput(prompt)}><span>{title}</span><ArrowUp size={15}/><small>{prompt}</small></button>)}</div></div> : <div className="message-list">{messages.map(message=><article className={`message-row ${message.role}`} key={message.id}>{message.role === "assistant" && <div className="assistant-avatar"><Image src="/aura-mark.png" alt="Aura" width={25} height={25}/></div>}<div className="message-content">{message.role === "user" && <div className="message-role user-message-role">{user?.avatarUrl ? <Image src={user.avatarUrl} alt="" width={20} height={20} unoptimized className="user-message-avatar"/> : <span className="user-message-avatar user-message-initial">{(user?.nickname || "나").slice(0,1).toUpperCase()}</span>}<span>나</span></div>}{message.role === "user" && Boolean(message.imagePreviews?.length) && <div className="user-image-previews">{message.imagePreviews?.map((src, index) => <Image key={index} src={src} alt={"첨부 이미지 " + (index + 1)} width={280} height={280} unoptimized/>)}</div>}<div className="message-text">{message.role === "assistant" ? <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} urlTransform={url => /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url) || url.startsWith("https://") || url.startsWith("http://") || url.startsWith("/") || url.startsWith("#source-") || url.startsWith("mailto:") ? url : ""} components={{ pre: ({children}) => <CodePre>{children}</CodePre>, img: ({src,alt}) => typeof src === "string" ? <Image src={src} alt={alt || "Aura가 생성한 이미지"} width={768} height={768} unoptimized className="generated-chat-image"/> : null, a: ({href,children}) => href?.startsWith("#source-") && uiPreferences.sourcePanel !== false ? <button type="button" className="inline-citation" onClick={() => setSourcePanel({sources:message.sources ?? [],selectedId:Number(href.slice(8))})}>{children}</button> : href?.match(/\.mp3(?:[?#]|$)/i) ? <audio controls preload="none" src={href} aria-label="생성된 음악 재생"/> : <a href={href} target={uiPreferences.linkNewTab === false ? "_self" : "_blank"} rel="noreferrer">{children}</a> }}>{uiPreferences.citeSources === false ? message.content : message.content.replace(/\[출처\s*(\d+)\]/g,"$&(#source-$1)")}</ReactMarkdown> : message.content}</div>{uiPreferences.showMessageTime === true && message.created_at && <time className="message-timestamp">{new Date(message.created_at).toLocaleString("ko-KR")}</time>}{message.role === "assistant" && Boolean(message.reasoningSummary) && <div className="message-sources-footer reasoning-footer"><button type="button" onClick={()=>setReasoningPanel(message.reasoningSummary ?? "")}><Brain size={14}/><span>추론 내용</span><strong>전체 보기</strong><ExternalLink size={13}/></button></div>}{message.role === "assistant" && uiPreferences.sourcePanel !== false && Boolean(message.sources?.length) && <div className="message-sources-footer"><button type="button" onClick={()=>setSourcePanel({sources:message.sources ?? []})}><Globe2 size={14}/><span>출처 {message.sources?.length}개</span><strong>전체 출처 보기</strong><ExternalLink size={13}/></button></div>}</div></article>)}{loading && <div className="message-row assistant"><div className="assistant-avatar"><Image src="/aura-mark.png" alt="Aura" width={25} height={25}/></div><div className="thinking"><span/><span/><span/>{uiPreferences.toolStatus !== false && <small>{loadingMessage || "질문을 살펴보고 답변을 작성하고 있어요"}</small>}</div></div>}<div ref={bottomRef}/></div>}
        </div>
        <div className="composer-wrap">
          {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="알림 닫기"><X size={14}/></button></div>}
          {attachments.length > 0 && <div className="attachment-tray">{attachments.map(a=><div className="attachment-chip" key={a.id}>{a.preview ? <Image src={a.preview} alt="" width={34} height={34} unoptimized/> : a.kind === "text" ? <FileText size={18}/> : <FileIcon size={18}/>}<span><strong>{a.name}</strong><small>{a.status === "processing" ? "파일 준비 중…" : a.status === "error" ? "분석 실패" : a.extracted ? "분석 완료" : "첨부됨"}</small></span><button onClick={() => removeAttachment(a.id)} aria-label="첨부 제거"><X size={14}/></button></div>)}</div>}
          <form className="composer" onSubmit={event => void sendMessage(event)}>
            <textarea ref={inputRef} value={input} onChange={event => { setInput(event.target.value); event.target.style.height = "auto"; event.target.style.height = Math.min(event.target.scrollHeight, 260) + "px"; }} onKeyDown={onKeyDown} placeholder={creativeMode === "image" ? "만들 이미지에 대해 설명해 주세요" : creativeMode === "music" ? "만들 음악의 분위기와 장르를 설명해 주세요" : "Aura에게 메시지 보내기"} rows={1} maxLength={24000} aria-label="메시지 입력"/>
            <div className="composer-bottom">
              <div className="composer-tools"><div className="composer-tool-wrap"><button className="composer-tool" type="button" aria-label="첨부 및 도구" aria-expanded={toolsOpen} onClick={() => setToolsOpen(v => !v)}><Plus size={19}/></button>{toolsOpen && <div className="composer-popover"><Link href="/studio" className="composer-popover-link"><FileText size={17}/><span><strong>Aura Studio</strong><small>채팅 안에서 작업 도구 열기</small></span></Link><button type="button" onClick={() => { setCreativeMode("image"); setAttachments([]); setToolsOpen(false); }}><ImageIcon size={17}/><span><strong>이미지 생성</strong><small>텍스트 설명으로 이미지 만들기</small></span></button><button type="button" onClick={() => { setCreativeMode("music"); setAttachments([]); setToolsOpen(false); }}><Music2 size={17}/><span><strong>음악 생성</strong><small>분위기와 장르를 설명해 음악 만들기</small></span></button><button type="button" onClick={() => fileRef.current?.click()}><UploadCloud size={17}/><span><strong>파일 업로드</strong><small>이미지, 문서, 코드 파일 선택</small></span></button><button type="button" onClick={() => { setReasoningMode(v => !v); setToolsOpen(false); }}><Brain size={17}/><span><strong>추론 요약 표시</strong><small>핵심 접근 방식과 판단 근거를 요약</small></span><span className={`toggle-dot ${reasoningMode ? "on" : ""}`}/></button><button type="button" onClick={() => { setWebSearch(v => !v); setToolsOpen(false); }}><Globe2 size={17}/><span><strong>웹 검색 사용</strong><small>이번 질문은 웹에서 직접 찾아봐요</small></span><span className={`toggle-dot ${webSearch ? "on" : ""}`}/></button></div>}</div><input ref={fileRef} hidden type="file" multiple accept="image/*,.txt,.md,.json,.csv,.log,.py,.js,.ts,.tsx,.jsx,.html,.css,.sql" onChange={e => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }}/><span className="composer-hint">{creativeMode ? (creativeMode === "image" ? "이미지 생성 모드 · 설명을 입력한 뒤 전송" : "음악 생성 모드 · 설명을 입력한 뒤 전송") : user ? "대화가 계정에 저장됩니다" : "비로그인 대화 · 기록은 저장되지 않습니다"}</span></div>
              <button className="send-button" type="submit" disabled={(!input.trim() && !attachments.length) || loading || attachments.some(a => a.status === "processing")} aria-label="메시지 전송">{loading ? <LoaderCircle size={18} className="spin"/> : <ArrowUp size={19}/>}</button>
            </div>
          </form>
          <p className="disclaimer">Aura는 AI이므로 답변에 오류가 있을 수 있어요. 중요한 정보는 확인해 주세요.</p>
        </div>
      </section>
    </main>
    {renameTarget !== null && <div className="source-panel-backdrop" role="presentation" onClick={() => !renameBusy && setRenameTarget(null)}><section className="aura-dialog" role="dialog" aria-modal="true" aria-labelledby="rename-dialog-title" onClick={event => event.stopPropagation()}><div className="aura-dialog-icon"><Pencil size={19}/></div><h2 id="rename-dialog-title">대화 이름 변경</h2><p>새로운 대화 제목을 입력해 주세요.</p><input autoFocus maxLength={72} value={renameTitle} onChange={event => setRenameTitle(event.target.value)} onKeyDown={event => {if(event.key==="Enter")void saveConversationTitle();if(event.key==="Escape")setRenameTarget(null)}} placeholder="대화 제목"/><div className="aura-dialog-actions"><button type="button" onClick={()=>setRenameTarget(null)} disabled={renameBusy}>취소</button><button type="button" className="primary" onClick={()=>void saveConversationTitle()} disabled={renameBusy||!renameTitle.trim()}>{renameBusy?<LoaderCircle size={15} className="spin"/>:<Check size={15}/>} 저장</button></div></section></div>}
    {reasoningPanel !== null && <div className="source-panel-backdrop" role="presentation" onClick={() => setReasoningPanel(null)}><section className="source-panel reasoning-panel" role="dialog" aria-modal="true" aria-labelledby="reasoning-panel-title" onClick={event => event.stopPropagation()}><header><div><span><Brain size={17}/></span><div><h2 id="reasoning-panel-title">추론 내용</h2><p>답변에 사용된 핵심 접근 방식과 확인 근거</p></div></div><button type="button" aria-label="추론 패널 닫기" onClick={() => setReasoningPanel(null)}><X size={19}/></button></header><div className="reasoning-panel-content"><ReactMarkdown remarkPlugins={[remarkGfm]}>{reasoningPanel}</ReactMarkdown></div></section></div>}
    {sourcePanel && <div className="source-panel-backdrop" role="presentation" onClick={() => setSourcePanel(null)}><section className="source-panel" role="dialog" aria-modal="true" aria-labelledby="source-panel-title" onClick={event => event.stopPropagation()}><header><div><span><Globe2 size={17}/></span><div><h2 id="source-panel-title">참고한 출처</h2><p>{sourcePanel.sources.length}개 자료 · 관련성 및 게시 시점 기준</p></div></div><button type="button" aria-label="출처 패널 닫기" onClick={() => setSourcePanel(null)}><X size={19}/></button></header><div className="source-panel-list">{sourcePanel.sources.map(source=><article id={`aura-source-${source.id}`} className={sourcePanel.selectedId===source.id?"selected":""} key={source.id}><div className="source-card-top"><span>출처 {source.id}</span><small>{source.domain}{source.publishedAt ? " · " + source.publishedAt : ""}</small></div><h3>{source.title}</h3><p>{source.snippet || "검색 결과에서 확인한 원문 자료입니다."}</p><a href={source.url} target="_blank" rel="noreferrer">원문 열기 <ExternalLink size={13}/></a></article>)}</div></section></div>}
    </>
  );
}
