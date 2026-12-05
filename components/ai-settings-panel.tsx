"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, Code2, FileText, Globe2, MessageCircle, Monitor, RotateCcw, Search, Shield, SlidersHorizontal, Sparkles, UserRound } from "lucide-react";

type Setting = { id: string; label: string; description: string; kind?: "toggle" | "select"; options?: string[]; defaultValue?: string | boolean };
const groups: { id: string; title: string; description: string; icon: typeof MessageCircle; items: Setting[] }[] = [
  { id: "answers", title: "답변", description: "답변을 얼마나 자세히, 어떤 방식으로 받을지 정해요.", icon: MessageCircle, items: [
    {id:"responseLength",label:"답변 분량",description:"짧고 빠른 답변부터 자세한 설명까지.",kind:"select",options:["짧게","보통","자세히","아주 자세히"],defaultValue:"보통"},
    {id:"structuredAnswers",label:"제목과 목록 사용",description:"내용이 길 때 제목과 목록으로 나눠 보여줘요.",defaultValue:true},
    {id:"factualMode",label:"정확한 정보 우선",description:"모르는 내용은 지어내지 않고 불확실하다고 말해요.",defaultValue:true},
    {id:"examples",label:"예시 함께 보기",description:"이해에 도움이 되면 짧은 예시를 덧붙여요.",defaultValue:true},
    {id:"showSteps",label:"순서대로 설명",description:"복잡한 과정은 단계별로 나눠 설명해요.",defaultValue:true},
    {id:"summaries",label:"마지막에 요약",description:"긴 답변 끝에 핵심만 다시 정리해요.",defaultValue:false},
    {id:"avoidRepetition",label:"같은 말 줄이기",description:"이미 설명한 내용을 되풀이하지 않아요.",defaultValue:true},
    {id:"answerFirst",label:"핵심부터 답하기",description:"질문의 핵심에 먼저 답하고 필요한 설명을 이어가요.",defaultValue:true},
    {id:"defineTerms",label:"용어 간단히 설명",description:"새로운 개념이 나오면 짧게 뜻을 덧붙여요.",defaultValue:true},
    {id:"showUncertainty",label:"불확실한 부분 표시",description:"추정이나 확인되지 않은 내용을 구분해요.",defaultValue:true},
  ]},
  { id: "voice", title: "말투와 언어", description: "Aura가 어떤 말투와 언어로 이야기할지 정해요.", icon: UserRound, items: [
    {id:"responseStyle",label:"기본 말투",description:"대화에서 사용할 기본 분위기예요.",kind:"select",options:["편안하게","담백하게","친근하게","전문적으로","차분하게"],defaultValue:"편안하게"},
    {id:"language",label:"답변 언어",description:"기본으로 사용할 언어예요.",kind:"select",options:["한국어","English","입력한 언어에 맞추기"],defaultValue:"한국어"},
    {id:"autoDetectLanguage",label:"입력 언어 따라가기",description:"질문 언어가 바뀌면 답변 언어도 맞춰요.",defaultValue:true},
    {id:"strictLanguage",label:"한국어 우선",description:"별도 요청이 없으면 한국어로 답해요.",defaultValue:true},
    {id:"personalTone",label:"말투 이어가기",description:"현재 대화에서 정한 말투를 유지해요.",defaultValue:true},
    {id:"explainJargon",label:"어려운 용어 풀어쓰기",description:"전문 용어가 나오면 쉬운 말로 덧붙여요.",defaultValue:true},
    {id:"metricUnits",label:"미터법 사용",description:"길이와 무게 등은 미터법을 먼저 써요.",defaultValue:true},
    {id:"dateContext",label:"날짜를 분명하게 쓰기",description:"오늘·내일처럼 헷갈릴 수 있는 날짜를 구체적으로 적어요.",defaultValue:true},
    {id:"avoidEmoji",label:"이모지 절제",description:"필요하지 않은 이모지는 자주 사용하지 않아요.",defaultValue:false},
  ]},
  { id: "reasoning", title: "생각과 풀이", description: "문제를 푸는 방식과 설명에 표시할 내용을 정해요.", icon: Sparkles, items: [
    {id:"reasoning",label:"추론 요약 보기",description:"답변에 핵심 접근 방식과 확인 근거를 요약해요.",defaultValue:false},
    {id:"showAssumptions",label:"전제 조건 표시",description:"답변이 어떤 조건을 바탕으로 하는지 알려줘요.",defaultValue:true},
    {id:"showAlternatives",label:"다른 방법도 보기",description:"선택지가 있으면 장단점을 함께 비교해요.",defaultValue:true},
    {id:"checkConstraints",label:"조건 다시 확인",description:"요청에 포함된 조건을 빠뜨리지 않았는지 확인해요.",defaultValue:true},
    {id:"verifyCalculations",label:"계산 다시 확인",description:"수치와 단위가 맞는지 확인하도록 요청해요.",defaultValue:true},
    {id:"debugMode",label:"오류 원인 자세히 보기",description:"문제가 생긴 이유와 해결 지점을 나눠 설명해요.",defaultValue:false},
  ]},
  { id: "search", title: "검색과 출처", description: "최신 정보를 찾고 근거를 표시하는 방식이에요.", icon: Globe2, items: [
    {id:"webSearch",label:"웹에서 최신 정보 찾기",description:"최신·실시간 정보가 필요한 질문이면 웹 검색을 사용해요.",defaultValue:true},
    {id:"citeSources",label:"답변 중간에 출처 표시",description:"검색한 정보가 나온 문장 가까이에 출처 번호를 붙여요.",defaultValue:true},
    {id:"sourcePanel",label:"답변 아래 출처 모아보기",description:"답변 끝에 전체 출처를 여는 패널을 보여줘요.",defaultValue:true},
    {id:"sourcePriority",label:"원문과 공식 자료 우선",description:"가능하면 공식 문서와 원문을 먼저 찾아요.",defaultValue:true},
    {id:"searchFreshness",label:"최근 자료 우선",description:"검색 결과에서 최근에 갱신된 자료를 우선해요.",defaultValue:true},
    {id:"searchOfficial",label:"공식 발표 먼저 찾기",description:"공식 기관과 서비스 운영자의 안내를 우선해요.",defaultValue:true},
  ]},
  { id: "coding", title: "코딩", description: "코드 작성과 오류 해결에 관한 설정이에요.", icon: Code2, items: [
    {id:"codeLanguage",label:"기본 코드 언어",description:"예제 코드에서 먼저 사용할 언어예요.",kind:"select",options:["자동으로 선택","TypeScript","JavaScript","Python","SQL","Java","C#","C++"],defaultValue:"자동으로 선택"},
    {id:"codeComments",label:"코드 주석 넣기",description:"필요한 부분에 동작을 설명하는 주석을 넣어요.",defaultValue:true},
    {id:"codeTypes",label:"타입과 입력값 확인",description:"가능하면 타입과 입력값 검증을 분명하게 작성해요.",defaultValue:true},
    {id:"secureCode",label:"보안도 함께 확인",description:"코드에서 흔한 보안 문제를 살펴봐요.",defaultValue:true},
    {id:"performance",label:"속도와 메모리 고려",description:"성능에 영향을 주는 부분도 살펴봐요.",defaultValue:true},
    {id:"tests",label:"테스트 코드 포함",description:"적절한 경우 실행해 볼 테스트를 함께 작성해요.",defaultValue:false},
    {id:"explainErrors",label:"오류 메시지 설명",description:"오류 문구가 뜻하는 바를 풀어서 알려줘요.",defaultValue:true},
    {id:"diffFormat",label:"바뀐 부분 위주로 보기",description:"수정할 때 변경된 부분을 중심으로 보여줘요.",defaultValue:false},
    {id:"explainArchitecture",label:"구조 함께 설명",description:"프로젝트 코드는 파일과 기능의 관계도 설명해요.",defaultValue:true},
  ]},
  { id: "files", title: "파일과 자료", description: "올린 파일을 읽고 답변에 활용하는 방법이에요.", icon: FileText, items: [
    {id:"fileNames",label:"파일 이름 표시",description:"대화에서 첨부한 파일 이름을 보여줘요.",defaultValue:true},
    {id:"ocrLanguage",label:"이미지 글자 읽기 언어",description:"이미지에서 글자를 읽을 때 사용할 언어예요.",kind:"select",options:["한국어 + 영어","한국어","영어"],defaultValue:"한국어 + 영어"},
    {id:"fileContext",label:"파일 내용 참고",description:"파일에서 읽은 내용을 질문과 함께 참고해요.",defaultValue:true},
    {id:"citeFiles",label:"파일 근거 구분",description:"파일에서 가져온 내용인지 알 수 있게 표시해요.",defaultValue:true},
    {id:"summarizeFiles",label:"긴 파일 먼저 요약",description:"내용이 긴 파일은 핵심부터 정리해요.",defaultValue:true},
    {id:"toolStatus",label:"작업 상태 표시",description:"파일을 읽거나 도구를 쓰는 동안 상태를 알려줘요.",defaultValue:true},
    {id:"preserveFormatting",label:"원본 서식 유지",description:"표와 문서의 구조를 가능한 한 유지해요.",defaultValue:true},
  ]},
  { id: "screen", title: "화면", description: "채팅 화면과 읽기 편의 설정이에요.", icon: Monitor, items: [
    {id:"theme",label:"화면 테마",description:"앱의 밝고 어두운 화면을 선택해요.",kind:"select",options:["다크","라이트","시스템 설정 따르기"],defaultValue:"다크"},
    {id:"fontSize",label:"글자 크기",description:"대화 본문 글자 크기예요.",kind:"select",options:["작게","보통","크게"],defaultValue:"보통"},
    {id:"reduceMotion",label:"움직임 줄이기",description:"화면 애니메이션을 줄여요.",defaultValue:false},
    {id:"highContrast",label:"글자 대비 높이기",description:"글자와 배경의 차이를 더 크게 해요.",defaultValue:false},
    {id:"wideTables",label:"넓은 표 좌우로 보기",description:"표가 화면보다 넓으면 가로로 이동해 볼 수 있어요.",defaultValue:true},
    {id:"linkNewTab",label:"외부 링크 새 탭에서 열기",description:"외부 사이트를 새 탭으로 열어요.",defaultValue:true},
    {id:"smoothScroll",label:"새 답변으로 이동",description:"새 답변이 오면 마지막 메시지로 이동해요.",defaultValue:true},
    {id:"compactMessages",label:"메시지 간격 줄이기",description:"대화 사이 여백을 조금 줄여요.",defaultValue:false},
    {id:"showMessageTime",label:"메시지 시간 표시",description:"각 메시지에 작성 시각을 표시해요.",defaultValue:false},
  ]},
  { id: "privacy", title: "기록과 개인정보", description: "대화 기록과 이 기기에 저장하는 설정이에요.", icon: Shield, items: [
    {id:"saveHistory",label:"대화 기록 저장",description:"로그인한 경우 대화를 계정에 저장해요.",defaultValue:true},
    {id:"privacyProtection",label:"민감한 정보 재노출 줄이기",description:"대화에 포함된 비밀번호나 인증 정보 등을 답변에서 다시 노출하지 않도록 해요.",defaultValue:true},
    {id:"clearDraft",label:"전송 후 입력창 비우기",description:"메시지를 보낸 뒤 입력창을 비워요.",defaultValue:true},
    {id:"maskSecrets",label:"비밀 정보 보호",description:"비밀번호와 토큰 등은 답변에 드러내지 않도록 해요.",defaultValue:true},
    {id:"privacyReminder",label:"개인정보 안내",description:"민감한 정보를 입력하지 않도록 안내해요.",defaultValue:false},
    {id:"localPreferences",label:"이 기기에 설정 저장",description:"설정값을 현재 브라우저에 저장해요.",defaultValue:true},
    {id:"confirmDelete",label:"대화 삭제 전 확인",description:"대화를 지우기 전에 한 번 더 확인해요.",defaultValue:true},
    {id:"timestamps",label:"시간 정보 표시",description:"필요한 경우 날짜와 시각을 함께 표시해요.",defaultValue:false},
    {id:"clearLocalData",label:"로컬 설정 초기화",description:"이 브라우저에 저장된 사용자 설정을 초기화해요.",defaultValue:false},
  ]},
];

const STORAGE_KEY = "aura.ai.preferences.v1";
const INSTRUCTIONS_KEY = "aura.ai.custom-instructions.v1";
const defaults = Object.fromEntries(groups.flatMap(group => group.items.map(item => [item.id, item.defaultValue ?? false]))) as Record<string, string | boolean>;

export default function AiSettingsPanel() {
  const [values, setValues] = useState<Record<string, string | boolean>>(defaults);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("answers");
  const [instructions, setInstructions] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const syncCategory = () => {
      const category = window.location.hash.replace("#ai-settings-", "");
      if (groups.some(group => group.id === category)) setSelected(category);
    };
    syncCategory();
    window.addEventListener("hashchange", syncCategory);
    return () => window.removeEventListener("hashchange", syncCategory);
  }, []);
  useEffect(() => {
    if (window.location.hash === "#ai-settings-" + selected) {
      window.requestAnimationFrame(() => document.getElementById("ai-settings-" + selected)?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, [selected]);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const savedInstructions = localStorage.getItem(INSTRUCTIONS_KEY);
      if (saved) {
        const restored = { ...defaults, ...(JSON.parse(saved) as Record<string, string | boolean>) };
        const styleAliases: Record<string, string> = { "균형": "편안하게", "친근함": "친근하게", "전문적": "전문적으로", "간결함": "담백하게", "학술적": "전문적으로" };
        const lengthAliases: Record<string, string> = { "매우 자세히": "아주 자세히" };
        const languageAliases: Record<string, string> = { "사용자 언어 자동 감지": "입력한 언어에 맞추기" };
        const themeAliases: Record<string, string> = { "시스템": "시스템 설정 따르기" };
        if (typeof restored.responseStyle === "string") restored.responseStyle = styleAliases[restored.responseStyle] ?? restored.responseStyle;
        if (typeof restored.responseLength === "string") restored.responseLength = lengthAliases[restored.responseLength] ?? restored.responseLength;
        if (typeof restored.language === "string") restored.language = languageAliases[restored.language] ?? restored.language;
        if (typeof restored.theme === "string") restored.theme = themeAliases[restored.theme] ?? restored.theme;
        if (restored.codeLanguage === "자동 감지") restored.codeLanguage = "자동으로 선택";
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setValues(restored);
      }
      if (savedInstructions) setInstructions(savedInstructions);
    } catch { /* use defaults */ }
    setReady(true);
  }, []);
  const update = (id: string, value: string | boolean) => setValues(current => {
    if (id === "clearLocalData" && value === true) {
      try { localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(INSTRUCTIONS_KEY); } catch { /* storage may be disabled */ }
      setInstructions("");
      return defaults;
    }
    const next = { ...current, [id]: value };
    try {
      if (next.localPreferences === false) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch { /* storage may be disabled */ }
    return next;
  });
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (term) return groups.map(group => ({...group, items: group.items.filter(item => (item.label + " " + item.description).toLowerCase().includes(term))})).filter(group => group.items.length);
    return groups.filter(group => group.id === selected);
  }, [query, selected]);
  const count = groups.reduce((sum, group) => sum + group.items.length, 0);
  const saveInstructions = (value: string) => {
    setInstructions(value);
    try {
      if (values.localPreferences === false) localStorage.removeItem(INSTRUCTIONS_KEY);
      else localStorage.setItem(INSTRUCTIONS_KEY, value.slice(0, 1000));
    } catch { /* storage may be disabled */ }
  };
  return <section className="settings-section ai-settings-section" id="ai-preferences">
    <div className="settings-section-heading"><div className="settings-section-icon"><SlidersHorizontal size={18}/></div><div><h2>AI 설정</h2><p>{count}개 설정을 원하는 항목별로 나눠 관리할 수 있어요.</p></div></div>
    <section className="aura-instructions">
      <div className="aura-instructions-heading"><BookOpen size={17}/><div><strong>나만의 지침</strong><small>Aura가 답할 때 계속 지켰으면 하는 내용을 적어 주세요.</small></div></div>
      <textarea value={instructions} onChange={event=>saveInstructions(event.target.value)} maxLength={1000} rows={5} placeholder={"예: 답변은 한국어로 작성해 줘.\n코드는 TypeScript를 우선 사용하고, 바뀐 파일과 이유를 알려줘.\n확실하지 않은 내용은 추측하지 말고 구분해 줘."}/>
      <div className="aura-instructions-footer"><span>최대 1,000자 · 이 브라우저에 자동 저장</span><span>{instructions.length}/1000</span></div>
    </section>
    <div className="ai-settings-toolbar"><div className="ai-settings-search"><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="설정 이름 검색"/></div><button type="button" className="secondary-settings-button" onClick={()=>{setValues(defaults);saveInstructions("");try{localStorage.setItem(STORAGE_KEY,JSON.stringify(defaults));}catch{}}}><RotateCcw size={14}/> 처음 설정으로</button></div>
    <div className="ai-settings-summary"><SlidersHorizontal size={15}/><span>{count}개 항목</span><span>{ready ? "자동 저장 중" : "설정 불러오는 중"}</span></div>
    {filtered.map(group=><div className="ai-settings-group" id={"ai-settings-" + group.id} key={group.id}><div className="ai-settings-group-head static"><span><strong>{group.title}</strong><small>{group.description}</small></span></div><div className="ai-settings-list">{group.items.map(item=><div className="ai-setting-row" key={item.id}><span className="ai-setting-copy"><strong>{item.label}</strong><small>{item.description}</small></span>{item.kind==="select"?<select value={String(values[item.id]??item.defaultValue)} onChange={event=>update(item.id,event.target.value)}>{item.options?.map(option=><option key={option}>{option}</option>)}</select>:<button type="button" role="switch" aria-checked={Boolean(values[item.id])} className={"ai-switch "+(values[item.id]?"on":"")} onClick={()=>update(item.id,!values[item.id])}><span/></button>}</div>)}</div></div>)}
    {query.trim() && filtered.length===0 && <p className="ai-settings-empty">검색한 설정이 없어요.</p>}
  </section>;
}
