"use client";

import { useEffect, useMemo, useState } from "react";
import { Brain, ChevronDown, RotateCcw, Search, SlidersHorizontal } from "lucide-react";

type Setting = { id: string; label: string; description: string; kind?: "toggle" | "select"; options?: string[]; defaultValue?: string | boolean };
const groups: { title: string; description: string; items: Setting[] }[] = [
  { title: "모델 및 응답", description: "모델 선택과 답변 생성 방식을 조정합니다.", items: [
    {id:"model",label:"기본 모델",description:"현재 연결된 Aura 모델을 사용합니다.",kind:"select",options:["Aura 기본 모델","빠른 응답","정확도 우선"],defaultValue:"Aura 기본 모델"},
    {id:"responseStyle",label:"응답 스타일",description:"답변의 기본 말투를 선택합니다.",kind:"select",options:["균형","친근함","전문적","간결함","학술적"],defaultValue:"균형"},
    {id:"responseLength",label:"답변 길이",description:"기본 답변 분량입니다.",kind:"select",options:["짧게","보통","자세히","매우 자세히"],defaultValue:"보통"},
    {id:"language",label:"응답 언어",description:"답변에 사용할 기본 언어입니다.",kind:"select",options:["한국어","English","사용자 언어 자동 감지"],defaultValue:"한국어"},
    {id:"autoDetectLanguage",label:"입력 언어 자동 감지",description:"사용자가 입력한 언어에 맞춰 답변합니다.",defaultValue:true},
    {id:"strictLanguage",label:"선택 언어 유지",description:"특별히 요청하지 않으면 설정 언어를 유지합니다.",defaultValue:true},
    {id:"temperature",label:"창의적인 표현",description:"답변 표현의 다양성을 높입니다.",defaultValue:false},
    {id:"factualMode",label:"정확성 우선 모드",description:"추측보다 확인 가능한 정보와 불확실성 표시를 우선합니다.",defaultValue:true},
    {id:"structuredAnswers",label:"구조화된 답변",description:"필요한 경우 제목과 목록으로 정리합니다.",defaultValue:true},
    {id:"avoidRepetition",label:"반복 표현 줄이기",description:"같은 설명을 불필요하게 반복하지 않습니다.",defaultValue:true},
  ]},
  { title: "추론 및 설명", description: "답변의 핵심 근거와 풀이 요약을 표시합니다.", items: [
    {id:"reasoning",label:"추론 요약 표시",description:"답변에 핵심 접근 방식과 판단 근거 요약을 포함합니다.",defaultValue:false},
    {id:"showSteps",label:"단계별 풀이",description:"복잡한 문제를 단계별 결과로 설명합니다.",defaultValue:true},
    {id:"showAssumptions",label:"가정 표시",description:"답변에 사용한 주요 가정을 구분합니다.",defaultValue:true},
    {id:"showUncertainty",label:"불확실성 표시",description:"확실하지 않은 부분을 명확하게 알립니다.",defaultValue:true},
    {id:"showAlternatives",label:"대안 비교",description:"유의미한 선택지가 있을 때 차이를 비교합니다.",defaultValue:true},
    {id:"verifyCalculations",label:"계산 검산",description:"수치 계산을 한 번 더 확인하도록 요청합니다.",defaultValue:true},
    {id:"codeExplanation",label:"코드 동작 설명",description:"코드 예제에 핵심 동작 설명을 덧붙입니다.",defaultValue:true},
    {id:"debugMode",label:"디버깅 분석",description:"오류 원인과 재현 조건을 구분해 설명합니다.",defaultValue:false},
  ]},
  { title: "대화 경험", description: "채팅 화면과 대화 동작을 설정합니다.", items: [
    {id:"enterToSend",label:"Enter로 전송",description:"Enter 전송, Shift+Enter 줄바꿈 동작을 사용합니다.",defaultValue:true},
    {id:"smoothScroll",label:"새 메시지 자동 스크롤",description:"새 답변이 오면 마지막 메시지로 이동합니다.",defaultValue:true},
    {id:"compactMessages",label:"간결한 메시지 간격",description:"메시지 사이 여백을 줄입니다.",defaultValue:false},
    {id:"markdown",label:"Markdown 렌더링",description:"제목, 목록, 표, 인용문을 서식으로 표시합니다.",defaultValue:true},
    {id:"codeHighlight",label:"코드 구문 강조",description:"코드 블록의 언어별 색상 강조를 사용합니다.",defaultValue:true},
    {id:"codeCopy",label:"코드 복사 버튼",description:"코드 블록에 복사 버튼을 표시합니다.",defaultValue:true},
    {id:"confirmDelete",label:"대화 삭제 확인",description:"대화 삭제 전 확인 절차를 표시합니다.",defaultValue:true},
    {id:"timestamps",label:"메시지 시간 표시",description:"각 메시지의 전송 시간을 표시합니다.",defaultValue:false},
  ]},
  { title: "개인화", description: "응답의 개인화 방식과 기억 관련 동작입니다.", items: [
    {id:"personalTone",label:"개인화된 말투",description:"대화 맥락에 맞는 말투를 사용합니다.",defaultValue:true},
    {id:"rememberPreferences",label:"응답 선호도 반영",description:"이 설정 페이지에서 선택한 응답 방식을 반영합니다.",defaultValue:true},
    {id:"explainJargon",label:"전문 용어 풀이",description:"어려운 용어를 처음 등장할 때 설명합니다.",defaultValue:true},
    {id:"examples",label:"예시 포함",description:"이해에 도움이 될 때 예시를 덧붙입니다.",defaultValue:true},
    {id:"summaries",label:"긴 답변 요약",description:"긴 답변의 핵심을 마지막에 정리합니다.",defaultValue:false},
    {id:"dateContext",label:"날짜 맥락 표시",description:"상대 날짜 표현이 혼동될 때 기준 날짜를 명확히 합니다.",defaultValue:true},
    {id:"sourcePriority",label:"근거 우선 답변",description:"가능한 경우 근거와 확인 가능한 출처를 우선합니다.",defaultValue:true},
    {id:"metricUnits",label:"미터법 우선",description:"단위가 필요한 경우 미터법을 우선합니다.",defaultValue:true},
  ]},
  { title: "코딩", description: "개발 및 코드 응답 설정입니다.", items: [
    {id:"codeLanguage",label:"기본 코드 언어",description:"코드 예제에서 우선 사용할 언어입니다.",kind:"select",options:["자동 감지","TypeScript","JavaScript","Python","SQL","Java","C#"],defaultValue:"자동 감지"},
    {id:"codeComments",label:"코드 주석 포함",description:"복잡한 코드에 핵심 주석을 포함합니다.",defaultValue:true},
    {id:"codeTypes",label:"타입 안정성 우선",description:"가능하면 명시적인 타입과 검증을 사용합니다.",defaultValue:true},
    {id:"secureCode",label:"보안 관점 검토",description:"코드 답변에서 흔한 보안 문제를 점검합니다.",defaultValue:true},
    {id:"performance",label:"성능 고려",description:"시간·메모리 효율을 함께 고려합니다.",defaultValue:true},
    {id:"tests",label:"테스트 예제 포함",description:"적절한 경우 테스트 코드나 검증 절차를 포함합니다.",defaultValue:false},
    {id:"explainErrors",label:"오류 메시지 풀이",description:"오류 문구가 의미하는 바를 설명합니다.",defaultValue:true},
    {id:"diffFormat",label:"변경점 중심 답변",description:"수정 요청에서 변경된 부분을 분명히 구분합니다.",defaultValue:false},
  ]},
  { title: "파일 및 도구", description: "첨부 파일과 도구 사용 방식입니다.", items: [
    {id:"fileNames",label:"파일명 표시",description:"첨부 파일의 이름을 대화에 표시합니다.",defaultValue:true},
    {id:"ocrLanguage",label:"OCR 언어",description:"이미지 문자 인식에 사용할 기본 언어입니다.",kind:"select",options:["한국어 + 영어","한국어","영어"],defaultValue:"한국어 + 영어"},
    {id:"fileContext",label:"첨부 내용 맥락 반영",description:"추출된 파일 텍스트를 질문과 함께 전달합니다.",defaultValue:true},
    {id:"citeFiles",label:"파일 근거 표시",description:"파일 내용에 근거한 답변임을 구분합니다.",defaultValue:true},
    {id:"summarizeFiles",label:"긴 파일 우선 요약",description:"긴 파일은 핵심을 먼저 정리합니다.",defaultValue:true},
    {id:"toolStatus",label:"도구 진행 상태",description:"도구를 사용하는 경우 진행 상황을 표시합니다.",defaultValue:true},
  ]},
  { title: "접근성 및 표시", description: "화면 표시와 읽기 편의 설정입니다.", items: [
    {id:"theme",label:"테마",description:"채팅 화면 테마를 선택합니다.",kind:"select",options:["다크","라이트","시스템"],defaultValue:"다크"},
    {id:"fontSize",label:"글자 크기",description:"채팅 본문 글자 크기입니다.",kind:"select",options:["작게","보통","크게"],defaultValue:"보통"},
    {id:"reduceMotion",label:"애니메이션 줄이기",description:"불필요한 움직임을 줄입니다.",defaultValue:false},
    {id:"highContrast",label:"대비 강화",description:"텍스트와 배경의 대비를 높입니다.",defaultValue:false},
    {id:"wideTables",label:"표 가로 스크롤",description:"넓은 표를 화면 안에서 가로 스크롤합니다.",defaultValue:true},
    {id:"linkNewTab",label:"외부 링크 새 탭",description:"외부 링크를 새 탭에서 엽니다.",defaultValue:true},
  ]},
  { title: "개인정보 및 기록", description: "대화 저장과 개인정보 관련 동작입니다.", items: [
    {id:"saveHistory",label:"대화 기록 저장",description:"로그인 상태에서 대화 기록을 저장합니다.",defaultValue:true},
    {id:"shareTraining",label:"학습 데이터 공유",description:"현재 Aura는 이 설정으로 학습 데이터 공유를 제어하지 않습니다.",defaultValue:false},
    {id:"clearDraft",label:"전송 후 입력창 비우기",description:"메시지를 전송한 뒤 입력창을 비웁니다.",defaultValue:true},
    {id:"maskSecrets",label:"민감 정보 주의",description:"답변에서 비밀번호와 토큰 등 비밀값 노출을 피합니다.",defaultValue:true},
    {id:"privacyReminder",label:"개인정보 안내",description:"민감한 정보 입력을 피하도록 안내합니다.",defaultValue:false},
    {id:"localPreferences",label:"이 기기에 설정 저장",description:"설정은 현재 브라우저의 로컬 저장소에 보관됩니다.",defaultValue:true},
  ]},
];

const STORAGE_KEY = "aura.ai.preferences.v1";
const defaults = Object.fromEntries(groups.flatMap(group => group.items.map(item => [item.id, item.defaultValue ?? false]))) as Record<string, string | boolean>;

export default function AiSettingsPanel() {
  const [values, setValues] = useState<Record<string, string | boolean>>(defaults);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string>("모델 및 응답");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setValues({ ...defaults, ...(JSON.parse(saved) as Record<string, string | boolean>) });
    } catch { /* use defaults */ }
    setReady(true);
  }, []);
  const update = (id: string, value: string | boolean) => {
    setValues(current => {
      const next = { ...current, [id]: value };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage may be disabled */ }
      return next;
    });
  };
  const filtered = useMemo(() => groups.map(group => ({...group, items: group.items.filter(item => (item.label + " " + item.description).toLowerCase().includes(query.toLowerCase()))})).filter(group => group.items.length), [query]);
  const count = groups.reduce((sum, group) => sum + group.items.length, 0);
  return <section className="settings-section ai-settings-section" id="ai-preferences">
    <div className="settings-section-heading"><div className="settings-section-icon"><Brain size={18}/></div><div><h2>AI 설정</h2><p>{count}개 세부 설정 · ChatGPT, Gemini, Claude에서 익숙한 응답 제어 기능을 참고한 개인화 옵션입니다.</p></div></div>
    <div className="ai-settings-toolbar"><div className="ai-settings-search"><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="설정 검색"/></div><button type="button" className="secondary-settings-button" onClick={()=>{setValues(defaults);try{localStorage.setItem(STORAGE_KEY,JSON.stringify(defaults));}catch{}}}><RotateCcw size={14}/> 기본값</button></div>
    <div className="ai-settings-summary"><SlidersHorizontal size={15}/><span>{count}개 설정</span><span>브라우저에 자동 저장</span><span>{ready ? "저장 준비 완료" : "설정 불러오는 중"}</span></div>
    {filtered.map(group=><div className="ai-settings-group" key={group.title}>
      <button type="button" className="ai-settings-group-head" onClick={()=>setExpanded(current=>current===group.title?"":group.title)} aria-expanded={expanded===group.title}><span><strong>{group.title}</strong><small>{group.description}</small></span><ChevronDown size={17} className={expanded===group.title?"expanded":""}/></button>
      {expanded===group.title && <div className="ai-settings-list">{group.items.map(item=><div className="ai-setting-row" key={item.id}><span className="ai-setting-copy"><strong>{item.label}</strong><small>{item.description}</small></span>{item.kind==="select" ? <select value={String(values[item.id] ?? item.defaultValue)} onChange={event=>update(item.id,event.target.value)}>{item.options?.map(option=><option key={option}>{option}</option>)}</select> : <button type="button" role="switch" aria-checked={Boolean(values[item.id])} className={"ai-switch "+(values[item.id]?"on":"")} onClick={()=>update(item.id,!values[item.id])}><span/></button>}</div>)}</div>}
    </div>)}
  </section>;
}
