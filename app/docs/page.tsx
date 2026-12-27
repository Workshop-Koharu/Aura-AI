"use client";
import Link from "next/link";
import {useState} from "react";
import {BookOpen,Code2,KeyRound,MessageSquare,ShieldCheck,Terminal,Copy,Check} from "lucide-react";
const sections=[["start","?쒖옉?섍린","?쒖옉"],["authentication","?몄쬆怨?API ??,"?쒖옉"],["endpoint","API ?붾뱶?ъ씤??,"API ?덊띁?곗뒪"],["node","JavaScript / Node.js","?덉젣 肄붾뱶"],["python","Python","?덉젣 肄붾뱶"],["discord","Discord 遊?留뚮뱾湲?,"媛?대뱶"],["vibe","諛붿씠釉?肄붾뵫 ?꾨＼?꾪듃","媛?대뱶"],["errors","?ㅻ쪟 肄붾뱶","李멸퀬"]];
const nodeCode=`const response = await fetch("https://aura.koharu.live/api/v1/chat/completions", {
  method: "POST",
  headers: { "Content-Type": "application/json",
    "Authorization": \`Bearer \${process.env.AURA_API_KEY}\` },
  body: JSON.stringify({ model: "aura", reasoning: true, web_search: true,
    messages: [{ role: "user", content: "?덈뀞, Aura!" }] })
});
if (!response.ok) throw new Error(\`Aura API: \${response.status}\`);
const data = await response.json();
console.log(data.choices[0].message.content);`;
const pythonCode=`import os, requests
response = requests.post(
    "https://aura.koharu.live/api/v1/chat/completions",
    headers={"Authorization": f"Bearer {os.environ['AURA_API_KEY']}",
             "Content-Type": "application/json"},
    json={"model":"aura","reasoning":True,"web_search":True,"messages":[{"role":"user","content":"?덈뀞, Aura!"}]},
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
  if (!prompt) return void message.reply("吏덈Ц???낅젰??二쇱꽭??");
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
    await message.reply((data.choices?.[0]?.message?.content ?? "鍮??듬?").slice(0,1900));
  } catch (error) {
    console.error("Aura API failed:", error);
    await message.reply("Aura API ?붿껌???ㅽ뙣?덉뒿?덈떎. ?ㅼ젙???뺤씤??二쇱꽭??");
  }
});
client.once("ready", () => console.log(\`Logged in as \${client.user.tag}\`));
client.login(process.env.DISCORD_BOT_TOKEN);`;
const promptText=`?덈뒗 Aura API瑜??ъ슜?섎뒗 ?숇젴???뚰봽?몄썾???붿??덉뼱??
API Base URL: https://aura.koharu.live
Endpoint: POST /api/v1/chat/completions
?몄쬆: Authorization: Bearer sk-aura-... (?뚯쑀???꾩슜 ??
??諛쒓툒: https://aura.koharu.live/api-keys (Aura ?뚯쑀??怨꾩젙 濡쒓렇???꾩닔)
?붿껌 JSON: {"model":"aura","messages":[{"role":"user","content":"吏덈Ц"}]}
?묐떟 ?띿뒪?? choices[0].message.content

援ы쁽 吏移?
1. 湲곗〈 ?꾨줈?앺듃 援ъ“? 湲곗닠 ?ㅽ깮??癒쇱? ?뺤씤?섍퀬 湲곗〈 ?⑦꽩???좎??쒕떎.
2. API ?ㅻ뒗 ?쒕쾭 ?섍꼍 蹂??AURA_API_KEY?먮쭔 ??ν븯怨??쒕쾭?먯꽌留?API瑜??몄텧?쒕떎.
3. API ?ㅻ? ?꾨줎?몄뿏?? 釉뚮씪?곗? 踰덈뱾, 紐⑤컮???? 怨듦컻 ??μ냼???ｌ? ?딅뒗??
4. ?ㅺ? ?녾굅???몄쬆 ?ㅻ쪟媛 諛쒖깮?섎㈃ 媛吏??듬??쇰줈 ?泥댄븯吏 留먭퀬 紐낇솗???ㅽ뙣 泥섎━?쒕떎.
5. ??꾩븘?? ?ㅽ듃?뚰겕 ?ㅻ쪟, HTTP ?ㅻ쪟瑜?援щ텇?섍퀬 ?낅젰媛믪쓣 寃利앺븳??
6. ?꾩슂???뚯씪留??섏젙?섍퀬 ?섍꼍 蹂?섏? ?ㅽ뻾쨌?뚯뒪??諛⑸쾿??臾몄꽌?뷀븳??
7. ?꾩쓽???ㅻ? 留뚮뱾嫄곕굹 Aura API ?묐떟???꾩“?섏? ?딅뒗??`;
function CodeBlock({title,code}:{title:string;code:string}){const [copied,setCopied]=useState(false);return <div className="docs-code"><div><span>{title}</span><button type="button" onClick={()=>{void navigator.clipboard.writeText(code);setCopied(true);}}>{copied?<Check size={13}/>:<Copy size={13}/>} {copied?"蹂듭궗??:"肄붾뱶 蹂듭궗"}</button></div><pre><code>{code}</code></pre></div>;}
export default function DocsPage(){return <main className="docs-layout"><aside className="docs-sidebar"><Link href="/" className="docs-brand"><span className="docs-mark">A</span><span>Aura <small>DEVELOPERS</small></span></Link><div className="docs-sidebar-label">DOCUMENTATION</div>{["?쒖옉","API ?덊띁?곗뒪","?덉젣 肄붾뱶","媛?대뱶","李멸퀬"].map(group=><div className="docs-nav-group" key={group}><p>{group}</p>{sections.filter(s=>s[2]===group).map(s=><a href={`#${s[0]}`} key={s[0]}>{s[0]==="start"?<BookOpen/>:s[0]==="authentication"?<KeyRound/>:s[0]==="endpoint"?<Terminal/>:s[0]==="discord"?<MessageSquare/>:<Code2/>}{s[1]}</a>)}</div>)}<div className="docs-sidebar-bottom"><Link href="/api-keys"><KeyRound size={15}/> API ??愿由?/Link><span>KCS - Koharu Coding Server</span></div></aside>
<article className="docs-content"><header className="docs-topbar"><span>媛쒕컻??臾몄꽌 <i>/</i> Aura API</span><nav><Link href="/api-keys">API ??愿由?/Link><Link href="/">Aura濡??뚯븘媛湲?/Link></nav></header><div className="docs-article"><div className="docs-breadcrumb">AURA API <i>쨌</i> DOCUMENTATION</div><h1>Aura API 媛쒕컻??臾몄꽌</h1><p className="docs-lead">?대뼡 ?깃낵 ?쒕퉬?ㅼ뿉?쒕룄 Aura??AI瑜??곌껐?섏꽭?? API ???섎굹濡?媛꾨떒?섍쾶 ?쒖옉?????덉뒿?덈떎.</p><div className="docs-meta"><span><b/> API ?댁쁺</span><span>REST 쨌 JSON</span><span>OpenAI ?명솚 ?묐떟 ?뺤떇</span></div>
<section id="start" className="docs-section"><h2>?쒖옉?섍린</h2><p>Aura API??HTTPS 湲곕컲 REST API?낅땲?? Chat Completions ?붾뱶?ъ씤?몄뿉 硫붿떆吏瑜?蹂대궡硫?Aura???묐떟??諛쏆쓣 ???덉뒿?덈떎.</p><div className="docs-callout"><ShieldCheck/><div><strong>癒쇱? API ?ㅻ? ?앹꽦?섏꽭??/strong><p>API ?ъ슜?먮뒗 ?뚯쑀??怨꾩젙?먯꽌 諛쒓툒???좏슚??API ?ㅺ? ?꾩슂?⑸땲?? ?ㅺ? ?녾굅???섎せ???ㅻ뒗 ?몄쬆 ?④퀎?먯꽌 嫄곕??⑸땲??</p><Link href="/api-keys">API ??留뚮뱾湲???/Link></div></div><ol><li><Link href="/login">Aura 怨꾩젙??濡쒓렇??/Link>?⑸땲??</li><li><Link href="/api-keys">API ??愿由?/Link>?먯꽌 ?ㅻ? ?앹꽦?⑸땲??</li><li>?ㅻ? ?쒕쾭 ?섍꼍 蹂??<code>AURA_API_KEY</code>????ν빀?덈떎.</li><li>?꾨옒 ?덉젣泥섎읆 API瑜??몄텧?⑸땲??</li></ol></section>
<section id="authentication" className="docs-section"><h2>?몄쬆怨?API ??/h2><p>紐⑤뱺 ?붿껌? HTTP Bearer ?몄쬆???ъ슜?⑸땲?? Aura API ?ㅻ뒗 OpenAI ?명솚 ?묐몢?ъ씤 <code>sk-aura-</code> ?뺤떇???ъ슜?⑸땲??</p><pre className="docs-inline-code">Authorization: Bearer sk-aura-諛쒓툒諛쏆?_??/pre><ul><li>?뚯쑀??怨꾩젙?먯꽌留?諛쒓툒?????덉쑝硫? 諛쒓툒???ㅻ뒗 ?뚯쑀???꾩슜?낅땲??</li><li>?꾩껜 ?ㅻ뒗 ?앹꽦 ????踰덈쭔 ?쒖떆?⑸땲??</li><li>?쒕쾭?먮뒗 SHA-256 ?댁떆留???λ맗?덈떎.</li><li>?먭린???ㅼ? ?꾩쓽濡?留뚮뱺 ?ㅻ뒗 ?몄쬆?섏? ?딆뒿?덈떎.</li><li>釉뚮씪?곗? 肄붾뱶??怨듦컻 ??μ냼???ㅻ? ?ы븿?섏? 留덉꽭??</li></ul></section>
<section id="endpoint" className="docs-section"><h2>API ?붾뱶?ъ씤??/h2><div className="docs-endpoint"><b>POST</b><code>https://aura.koharu.live/api/v1/chat/completions</code></div><h3>?붿껌 ?꾨뱶</h3><table className="docs-table"><thead><tr><th>?꾨뱶</th><th>???/th><th>?ㅻ챸</th></tr></thead><tbody><tr><td><code>model</code></td><td>string</td><td><code>aura</code></td></tr><tr><td><code>messages</code></td><td>array</td><td>role怨?content瑜?媛吏?1~32媛?硫붿떆吏</td></tr><tr><td><code>max_tokens</code></td><td>number</td><td>?좏깮, 理쒕? 4096</td></tr><tr><td><code>temperature</code></td><td>number</td><td>?좏깮, 0~1.2</td></tr><tr><td><code>reasoning</code></td><td>boolean</td><td>?좏깮, ?듭떖 ?묎렐 諛⑹떇 ?ㅻ챸 ?쒖꽦??/td></tr><tr><td><code>web_search</code></td><td>boolean</td><td>?좏깮, ??寃??諛?異쒖쿂 諛섑솚</td></tr><tr><td><code>top_p</code></td><td>number</td><td>?좏깮, 0.1~1</td></tr></tbody></table><p>硫붿떆吏 role? <code>system</code>, <code>user</code>, <code>assistant</code>瑜?吏?먰빀?덈떎. 硫붿떆吏??理쒕? 16,000?? ?꾩껜 理쒕? 48,000?먯엯?덈떎. <code>reasoning: true</code>濡??듬????듭떖 洹쇨굅 ?ㅻ챸??耳쒓퀬, <code>web_search: true</code>濡???寃?됯낵 異쒖쿂 諛섑솚???붿껌?????덉뒿?덈떎.</p><h3>?묐떟 ?뺤떇</h3><pre className="docs-inline-code">{`{
  "id": "chatcmpl_...",
  "object": "chat.completion",
  "model": "aura",
  "choices": [{
    "index": 0,
    "message": { "role": "assistant", "content": "?덈뀞?섏꽭??" },
    "finish_reason": "stop"
  }]
}`}</pre></section>
<section id="node" className="docs-section"><h2>JavaScript / Node.js</h2><p>Node.js 18 ?댁긽?먯꽌 湲곕낯 <code>fetch</code>瑜??ъ슜?⑸땲?? ?쒕쾭???섍꼍 蹂?섏뿉 ?ㅻ? ??ν븯?몄슂.</p><CodeBlock title="JavaScript 쨌 fetch" code={nodeCode}/><pre className="docs-inline-code">AURA_API_KEY=sk-aura-諛쒓툒諛쏆?_??/pre></section>
<section id="python" className="docs-section"><h2>Python</h2><p><code>requests</code> ?⑦궎吏瑜??ъ슜???덉젣?낅땲?? <code>pip install requests</code>濡??ㅼ튂?섏꽭??</p><CodeBlock title="Python 쨌 requests" code={pythonCode}/></section>
<section id="discord" className="docs-section"><h2>Discord 遊?留뚮뱾湲?/h2><p>Discord.js v14?먯꽌 <code>!aura 吏덈Ц</code> 紐낅졊?쇰줈 Aura瑜??몄텧?⑸땲??</p><h3>?⑦궎吏 ?ㅼ튂</h3><pre className="docs-inline-code">npm install discord.js dotenv</pre><h3>?섍꼍 蹂??(.env)</h3><pre className="docs-inline-code">{`DISCORD_BOT_TOKEN=?붿뒪肄붾뱶_遊??좏겙
AURA_API_KEY=sk-aura-諛쒓툒諛쏆?_??}</pre><h3>遊?肄붾뱶 (index.js)</h3><CodeBlock title="Discord.js v14 쨌 index.js" code={discordCode}/><div className="docs-callout"><ShieldCheck/><div><strong>?좏겙 蹂댁븞</strong><p>Discord 遊??좏겙怨?Aura API ?ㅻ뒗 ?쒕쾭 ?섍꼍 蹂?섎줈 愿由ы븯?몄슂. <code>.env</code>瑜?怨듦컻 ??μ냼???щ━吏 留덉꽭??</p></div></div></section>
<section id="vibe" className="docs-section"><h2>諛붿씠釉?肄붾뵫??AI ?꾨＼?꾪듃</h2><p>?꾨옒 ?꾨＼?꾪듃瑜??ㅻⅨ AI 肄붾뵫 ?꾧뎄???꾨떖?섎㈃ Aura API ?곕룞 ?붽뎄?ы빆??紐낇솗???꾨떖?????덉뒿?덈떎.</p><CodeBlock title="蹂듭궗?댁꽌 AI?먭쾶 ?꾨떖???꾨＼?꾪듃" code={promptText}/><p className="docs-note">?앹꽦??肄붾뱶?먯꽌 API ?ㅺ? ?쒕쾭?먮쭔 議댁옱?섎뒗吏, ?ㅼ젣 ?ㅺ? ?놁쓣 ???붿껌??嫄곕??섎뒗吏 ?뺤씤?섏꽭??</p></section>
<section id="errors" className="docs-section"><h2>?ㅻ쪟 肄붾뱶</h2><table className="docs-table"><thead><tr><th>HTTP</th><th>肄붾뱶</th><th>?섎?</th></tr></thead><tbody><tr><td>400</td><td><code>invalid_request_error</code></td><td>?붿껌 ?먮뒗 硫붿떆吏 ?뺤떇 ?ㅻ쪟</td></tr><tr><td>401</td><td><code>invalid_api_key</code></td><td>???꾨씫, ?꾩“, ?먭린 ?먮뒗 ?섎せ????/td></tr><tr><td>413</td><td><code>invalid_request_error</code></td><td>?낅젰 ?ш린 ?쒗븳 珥덇낵</td></tr><tr><td>429</td><td><code>upstream_error</code></td><td>紐⑤뜽 ?쒕쾭 ?ъ슜???쒗븳</td></tr><tr><td>502</td><td><code>upstream_error</code></td><td>紐⑤뜽 ?쒕쾭 ?곌껐 ?먮뒗 ?묐떟 ?ㅻ쪟</td></tr><tr><td>503</td><td><code>server_error</code></td><td>API ?쒕쾭 ?ㅼ젙 誘몄셿猷?/td></tr></tbody></table></section><footer className="docs-footer"><span>짤 Aura AI 쨌 KCS - Koharu Coding Server</span><Link href="/api-keys">API ??愿由???/Link><details className="docs-v1"><summary>{"v1 " + "\ud3bc\uccd0\uc11c \ubcf4\uae30"}</summary><div><h3>{"Aura API v1 " + "\ucc38\uc870 \uc815\ubcf4"}</h3><p>{"\ubc84\uc804: v1 \u00b7 \uc5d4\ub4dc\ud3ec\uc778\ud2b8: POST /api/v1/chat/completions"}</p><p>{"\uc778\uc99d: Bearer Aura API \ud0a4. \uc751\ub2f5: chat.completion JSON. \ucd5c\ub300 32\uac1c \uba54\uc2dc\uc9c0, \uc804\uccb4 48,000\uc790."}</p><p>{"\uc0c1\uc138 \uc694\uccad \ud544\ub4dc\uc640 \uc624\ub958 \ucf54\ub4dc\ub294 \uc704\uc758 v1 API \ub808\ud37c\ub7f0\uc2a4\ub97c \ucc38\uc870\ud558\uc138\uc694."}</p></div></details></footer></div></article></main>;}

