"use client";
import Link from "next/link";
import {useState} from "react";
import {BookOpen,Code2,KeyRound,MessageSquare,ShieldCheck,Terminal,Copy,Check} from "lucide-react";
const sections=[["start","시작하기","시작"],["authentication","인증과 API 키","시작"],["endpoint","API 엔드포인트","API 레퍼런스"],["node","JavaScript / Node.js","예제 코드"],["python","Python","예제 코드"],["discord","Discord 봇 만들기","가이드"],["vibe","바이브 코딩 프롬프트","가이드"],["errors","오류 코드","참고"]];
const nodeCode=`const response = await fetch("https://aura.koharu.live/api/v1/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json",
    "Authorization": \`Bearer \${process.env.AURA_API_KEY}\` },
  body: JSON.stringify({ model: "aura", reasoning: true, web_search: true,
    messages: [{ role: "user", content: "안녕, Aura!" }] })
});
if (!response.ok) throw new Error(\`Aura API: \${response.status}\`);
const data = await response.json();
console.log(data.choices[0].message.content);`;
const pythonCode=`import os, requests
response = requests.post(
    "https://aura.koharu.live/api/v1/chat/completions",
    headers={"Authorization": f"Bearer {os.environ['AURA_API_KEY']}",
             "Content-Type": "application/json"},
    json={"model":"aura","reasoning":True,"web_search":True,"messages":[{"role":"user","content":"안녕, Aura!"}]},
    timeout=60,
)
response.raise_for_status()
print(response.json()["choices"][0]["message"]["content"])`;
const discordCode=`import "dotenv/config";
import { Client, GatewayIntentBits } from "discord.js";
const client = new Client({ intents: [GatewayIntentBits.Guilds,
  GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });
client.on("messageCreate", async (message) => {
  if (message.author.bot || !message.content.startsWith("!aura")) return;
  const prompt = message.content.slice(5).trim();
  if (!prompt) return void message.reply("질문을 입력해 주세요.");
  await message.channel.sendTyping();
  try {
    const response = await fetch("https://aura.koharu.live/api/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json",
        "Authorization": \`Bearer \${process.env.AURA_API_KEY}\` },
      body: JSON.stringify({ model:"aura", reasoning:true, web_search:true, messages:[{role:"user",content:prompt}] })
    });
    if (!response.ok) throw new Error(\`API \${response.status}\`);
    const data = await response.json();
    await message.reply((data.choices?.[0]?.message?.content ?? "빈 답변").slice(0,1900));
  } catch (error) {
    console.error("Aura API failed:", error);
    await message.reply("Aura API 요청에 실패했습니다. 설정을 확인해 주세요.");
  }
});
client.once("ready", () => console.log(\`Logged in as \${client.user.tag}\`));
client.login(process.env.DISCORD_BOT_TOKEN);`;
const promptText=`너는 Aura API를 사용하는 숙련된 소프트웨어 엔지니어다.
API Base URL: https://aura.koharu.live
Endpoint: POST /api/v1/chat/completions
인증: Authorization: Bearer aura_live_... (실제 발급된 키만 허용)
키 발급: https://aura.koharu.live/api-keys (Aura 계정 로그인 필수)
요청 JSON: {"model":"aura","messages":[{"role":"user","content":"질문"}]}
응답 텍스트: choices[0].message.content

구현 지침:
1. 기존 프로젝트 구조와 기술 스택을 먼저 확인하고 기존 패턴을 유지한다.
2. API 키는 서버 환경 변수 AURA_API_KEY에만 저장하고 서버에서만 API를 호출한다.
3. API 키를 프론트엔드, 브라우저 번들, 모바일 앱, 공개 저장소에 넣지 않는다.
4. 키가 없거나 인증 오류가 발생하면 가짜 답변으로 대체하지 말고 명확히 실패 처리한다.
5. 타임아웃, 네트워크 오류, HTTP 오류를 구분하고 입력값을 검증한다.
6. 필요한 파일만 수정하고 환경 변수와 실행·테스트 방법을 문서화한다.
7. 임의의 키를 만들거나 Aura API 응답을 위조하지 않는다.`;
function CodeBlock({title,code}:{title:string;code:string}){const [copied,setCopied]=useState(false);return <div className="docs-code"><div><span>{title}</span><button type="button" onClick={()=>{void navigator.clipboard.writeText(code);setCopied(true);}}>{copied?<Check size={13}/>:<Copy size={13}/>} {copied?"복사됨":"코드 복사"}</button></div><pre><code>{code}</code></pre></div>;}
export default function DocsPage(){return <main className="docs-layout"><aside className="docs-sidebar"><Link href="/" className="docs-brand"><span className="docs-mark">A</span><span>Aura <small>DEVELOPERS</small></span></Link><div className="docs-sidebar-label">DOCUMENTATION</div>{["시작","API 레퍼런스","예제 코드","가이드","참고"].map(group=><div className="docs-nav-group" key={group}><p>{group}</p>{sections.filter(s=>s[2]===group).map(s=><a href={`#${s[0]}`} key={s[0]}>{s[0]==="start"?<BookOpen/>:s[0]==="authentication"?<KeyRound/>:s[0]==="endpoint"?<Terminal/>:s[0]==="discord"?<MessageSquare/>:<Code2/>}{s[1]}</a>)}</div>)}<div className="docs-sidebar-bottom"><Link href="/api-keys"><KeyRound size={15}/> API 키 관리</Link><span>KCS - Koharu Coding Server</span></div></aside>
<article className="docs-content"><header className="docs-topbar"><span>개발자 문서 <i>/</i> Aura API</span><nav><Link href="/api-keys">API 키 관리</Link><Link href="/">Aura로 돌아가기</Link></nav></header><div className="docs-article"><div className="docs-breadcrumb">AURA API <i>·</i> DOCUMENTATION</div><h1>Aura API 개발자 문서</h1><p className="docs-lead">어떤 앱과 서비스에서도 Aura의 AI를 연결하세요. API 키 하나로 간단하게 시작할 수 있습니다.</p><div className="docs-meta"><span><b/> API 운영</span><span>REST · JSON</span><span>OpenAI 호환 응답 형식</span></div>
<section id="start" className="docs-section"><h2>시작하기</h2><p>Aura API는 HTTPS 기반 REST API입니다. Chat Completions 엔드포인트에 메시지를 보내면 Aura의 응답을 받을 수 있습니다.</p><div className="docs-callout"><ShieldCheck/><div><strong>먼저 API 키를 생성하세요</strong><p>API 사용에는 Aura 계정과 유효한 API 키가 필요합니다. 키가 없거나 잘못된 키는 인증 단계에서 거부됩니다.</p><Link href="/api-keys">API 키 만들기 →</Link></div></div><ol><li><Link href="/login">Aura 계정에 로그인</Link>합니다.</li><li><Link href="/api-keys">API 키 관리</Link>에서 키를 생성합니다.</li><li>키를 서버 환경 변수 <code>AURA_API_KEY</code>에 저장합니다.</li><li>아래 예제처럼 API를 호출합니다.</li></ol></section>
<section id="authentication" className="docs-section"><h2>인증과 API 키</h2><p>모든 요청은 HTTP Bearer 인증을 사용합니다. Aura API 키는 <code>aura_live_</code> 접두사로 시작하며 <code>sk-</code> 형식은 사용하지 않습니다.</p><pre className="docs-inline-code">Authorization: Bearer aura_live_발급받은_키</pre><ul><li>로그인한 계정에서만 발급할 수 있습니다.</li><li>전체 키는 생성 시 한 번만 표시됩니다.</li><li>서버에는 SHA-256 해시만 저장됩니다.</li><li>폐기된 키와 임의로 만든 키는 인증되지 않습니다.</li><li>브라우저 코드나 공개 저장소에 키를 포함하지 마세요.</li></ul></section>
<section id="endpoint" className="docs-section"><h2>API 엔드포인트</h2><div className="docs-endpoint"><b>POST</b><code>https://aura.koharu.live/api/v1/chat/completions</code></div><h3>요청 필드</h3><table className="docs-table"><thead><tr><th>필드</th><th>타입</th><th>설명</th></tr></thead><tbody><tr><td><code>model</code></td><td>string</td><td><code>aura</code></td></tr><tr><td><code>messages</code></td><td>array</td><td>role과 content를 가진 1~32개 메시지</td></tr><tr><td><code>max_tokens</code></td><td>number</td><td>선택, 최대 4096</td></tr><tr><td><code>temperature</code></td><td>number</td><td>선택, 0~1.2</td></tr><tr><td><code>reasoning</code></td><td>boolean</td><td>선택, 핵심 접근 방식 설명 활성화</td></tr><tr><td><code>web_search</code></td><td>boolean</td><td>선택, 웹 검색 및 출처 반환</td></tr><tr><td><code>top_p</code></td><td>number</td><td>선택, 0.1~1</td></tr></tbody></table><p>메시지 role은 <code>system</code>, <code>user</code>, <code>assistant</code>를 지원합니다. 메시지당 최대 16,000자, 전체 최대 48,000자입니다. <code>reasoning: true</code>로 답변의 핵심 근거 설명을 켜고, <code>web_search: true</code>로 웹 검색과 출처 반환을 요청할 수 있습니다.</p><h3>응답 형식</h3><pre className="docs-inline-code">{`{
  "id": "chatcmpl_...",
  "object": "chat.completion",
  "model": "aura",
  "choices": [{
    "index": 0,
    "message": { "role": "assistant", "content": "안녕하세요!" },
    "finish_reason": "stop"
  }]
}`}</pre></section>
<section id="node" className="docs-section"><h2>JavaScript / Node.js</h2><p>Node.js 18 이상에서 기본 <code>fetch</code>를 사용합니다. 서버의 환경 변수에 키를 저장하세요.</p><CodeBlock title="JavaScript · fetch" code={nodeCode}/><pre className="docs-inline-code">AURA_API_KEY=aura_live_발급받은_키</pre></section>
<section id="python" className="docs-section"><h2>Python</h2><p><code>requests</code> 패키지를 사용한 예제입니다. <code>pip install requests</code>로 설치하세요.</p><CodeBlock title="Python · requests" code={pythonCode}/></section>
<section id="discord" className="docs-section"><h2>Discord 봇 만들기</h2><p>Discord.js v14에서 <code>!aura 질문</code> 명령으로 Aura를 호출합니다.</p><h3>패키지 설치</h3><pre className="docs-inline-code">npm install discord.js dotenv</pre><h3>환경 변수 (.env)</h3><pre className="docs-inline-code">{`DISCORD_BOT_TOKEN=디스코드_봇_토큰
AURA_API_KEY=aura_live_발급받은_키`}</pre><h3>봇 코드 (index.js)</h3><CodeBlock title="Discord.js v14 · index.js" code={discordCode}/><div className="docs-callout"><ShieldCheck/><div><strong>토큰 보안</strong><p>Discord 봇 토큰과 Aura API 키는 서버 환경 변수로 관리하세요. <code>.env</code>를 공개 저장소에 올리지 마세요.</p></div></div></section>
<section id="vibe" className="docs-section"><h2>바이브 코딩용 AI 프롬프트</h2><p>아래 프롬프트를 다른 AI 코딩 도구에 전달하면 Aura API 연동 요구사항을 명확히 전달할 수 있습니다.</p><CodeBlock title="복사해서 AI에게 전달할 프롬프트" code={promptText}/><p className="docs-note">생성된 코드에서 API 키가 서버에만 존재하는지, 실제 키가 없을 때 요청이 거부되는지 확인하세요.</p></section>
<section id="errors" className="docs-section"><h2>오류 코드</h2><table className="docs-table"><thead><tr><th>HTTP</th><th>코드</th><th>의미</th></tr></thead><tbody><tr><td>400</td><td><code>invalid_request_error</code></td><td>요청 또는 메시지 형식 오류</td></tr><tr><td>401</td><td><code>invalid_api_key</code></td><td>키 누락, 위조, 폐기 또는 잘못된 키</td></tr><tr><td>413</td><td><code>invalid_request_error</code></td><td>입력 크기 제한 초과</td></tr><tr><td>429</td><td><code>upstream_error</code></td><td>모델 서버 사용량 제한</td></tr><tr><td>502</td><td><code>upstream_error</code></td><td>모델 서버 연결 또는 응답 오류</td></tr><tr><td>503</td><td><code>server_error</code></td><td>API 서버 설정 미완료</td></tr></tbody></table></section><footer className="docs-footer"><span>© Aura AI · KCS - Koharu Coding Server</span><Link href="/api-keys">API 키 관리 →</Link><details className="docs-v1"><summary>{"v1 " + "\ud3bc\uccd0\uc11c \ubcf4\uae30"}</summary><div><h3>{"Aura API v1 " + "\ucc38\uc870 \uc815\ubcf4"}</h3><p>{"\ubc84\uc804: v1 \u00b7 \uc5d4\ub4dc\ud3ec\uc778\ud2b8: POST /api/v1/chat/completions"}</p><p>{"\uc778\uc99d: Bearer Aura API \ud0a4. \uc751\ub2f5: chat.completion JSON. \ucd5c\ub300 32\uac1c \uba54\uc2dc\uc9c0, \uc804\uccb4 48,000\uc790."}</p><p>{"\uc0c1\uc138 \uc694\uccad \ud544\ub4dc\uc640 \uc624\ub958 \ucf54\ub4dc\ub294 \uc704\uc758 v1 API \ub808\ud37c\ub7f0\uc2a4\ub97c \ucc38\uc870\ud558\uc138\uc694."}</p></div></details></footer></div></article></main>;}
