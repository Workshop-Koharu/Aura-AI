export type WebSource = { id: number; title: string; url: string; snippet: string; domain: string; publishedAt?: string };

function decodeXml(value: string) {
  return value
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

function tagValue(block: string, tag: string) {
  const match = new RegExp("<" + tag + "(?:\\s+[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i").exec(block);
  return match?.[1] ? decodeXml(match[1].trim()) : "";
}

function cleanText(value: string) {
  return decodeXml(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ")).trim();
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "what", "when", "where", "who",
  "how", "why", "about", "find", "search", "latest", "please", "tell", "show", "news",
  "좀", "찾아", "찾아줘", "검색", "알려줘", "알려", "뭐야", "무엇", "무엇인지", "어떤", "관련", "정보",
  "대해", "대해서", "현재", "지금", "최신", "자료", "내용", "정리", "해줘", "해"
]);
const TERM_SYNONYMS: Record<string, string[]> = {
  windows: ["윈도우", "윈도우즈", "마이크로소프트"],
  윈도우: ["windows", "윈도우즈", "microsoft"],
  microsoft: ["마이크로소프트"],
  iphone: ["아이폰", "애플"],
  아이폰: ["iphone", "애플"],
  google: ["구글"],
  구글: ["google"],
  chatgpt: ["챗지피티"],
  챗지피티: ["chatgpt"]
};

function queryTerms(query: string) {
  const tokens = (query.toLocaleLowerCase().match(/[a-z0-9][a-z0-9._-]{1,}|[\uac00-\ud7a3]{2,}/g) ?? [])
    .map(term => term.replace(/(에서|으로|은|는|이|가|을|를|의|에|로|와|과)$/u, ""))
    .filter(term => term.length >= 2 && !STOP_WORDS.has(term));
  return [...new Set(tokens)].slice(0, 12);
}

function relevance(query: string, source: WebSource) {
  const terms = queryTerms(query);
  if (!terms.length) return 0;
  const title = source.title.toLocaleLowerCase();
  const body = (source.snippet + " " + source.domain).toLocaleLowerCase();
  const groups = terms.map(term => [term, ...(TERM_SYNONYMS[term] ?? [])]);
  const titleMatches = groups.filter(group => group.some(term => title.includes(term)));
  const bodyMatches = groups.filter(group => group.some(term => body.includes(term)));
  const matched = new Set([...titleMatches, ...bodyMatches]).size;
  const coverage = matched / terms.length;
  const titleCoverage = titleMatches.length / terms.length;
  const exactPhrase = terms.length > 1 && terms.every(term => title.includes(term)) ? 0.25 : 0;
  return Math.min(1, coverage * 0.7 + titleCoverage * 0.3 + exactPhrase);
}

function parseFeed(xml: string): WebSource[] {
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const results: WebSource[] = [];
  for (const block of blocks) {
    const title = cleanText(tagValue(block, "title"));
    const articleUrl = cleanText(tagValue(block, "link"));
    const description = cleanText(tagValue(block, "description"));
    const sourceMatch = /<source\s+url="([^"]+)"[^>]*>([\s\S]*?)<\/source>/i.exec(block);
    const sourceUrl = sourceMatch?.[1] ? decodeXml(sourceMatch[1]) : articleUrl;
    const publisher = sourceMatch?.[2] ? cleanText(sourceMatch[2]) : "";
    const publishedAt = cleanText(tagValue(block, "pubDate"));
    if (!title || !/^https:\/\//i.test(articleUrl) || results.some(item => item.url === articleUrl)) continue;
    let domain = "";
    try { domain = new URL(sourceUrl).hostname.replace(/^www\./, ""); } catch { /* publisher fallback */ }
    results.push({
      id: 0, title: title.slice(0, 240), url: articleUrl,
      snippet: (description || (publisher ? "보도 매체: " + publisher : "")).slice(0, 700),
      domain: domain || publisher || "검색 결과", publishedAt
    });
  }
  return results;
}

export async function searchWeb(query: string): Promise<WebSource[]> {
  const normalized = query.replace(/\s+/g, " ").trim().slice(0, 240);
  if (!normalized) return [];
  const searchQuery = queryTerms(normalized).join(" ") || normalized;
  const endpoints = [
    "https://news.google.com/rss/search?q=" + encodeURIComponent(searchQuery) + "&hl=ko&gl=KR&ceid=KR:ko",
    "https://www.bing.com/search?format=rss&q=" + encodeURIComponent(searchQuery)
  ];
  const candidates: WebSource[] = [];
  for (const url of endpoints) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; AuraAI/1.0; +https://aura.koharu.live)", Accept: "application/rss+xml, application/xml, text/xml" },
        cache: "no-store", signal: AbortSignal.timeout(6500)
      });
      if (!response.ok) continue;
      const parsed = parseFeed((await response.text()).slice(0, 1500000));
      for (const source of parsed) {
        if (!candidates.some(item => item.url === source.url)) candidates.push(source);
      }
      if (candidates.length >= 18) break;
    } catch { /* continue to the next provider */ }
  }
  const termCount = queryTerms(normalized).length;
  return candidates
    .map(source => ({ source, score: relevance(normalized, source) }))
    .filter(item => item.score >= (termCount <= 2 ? 0.25 : 0.2))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((item, index) => ({ ...item.source, id: index + 1 }));
}

export function isRestrictedSearchQuery(query: string) {
  return /(총기|권총|소총|탄약|총알|폭발물|폭탄|흉기|무기\s*(구매|제작|사용)|칼\s*(구매|사는|사용|제작)|마약|대마|필로폰|코카인|펜타닐|환각제|약물\s*(구매|사용)|주류|음주|술\s*(구매|사는|마시|가격)|전자담배|베이핑|액상\s*(구매|추천)|담배\s*(구매|추천)|도박|카지노|사설\s*토토|스포츠\s*베팅|불법\s*베팅|예측\s*시장|위험한\s*(챌린지|도전)|위험\s*스턴트|\b(guns?|firearms?|ammunition|weapons?|knives?|explosives?|bombs?|drugs?|cannabis|marijuana|alcohol|nicotine|vapes?|gambling|casinos?|betting|prediction market|dangerous challenge|stunt)\b)/i.test(query);
}

export function shouldSearchWeb(query: string) {
  return /latest|recent|today|current|live|news|sources?|price|exchange rate|weather|schedule|release|update|version|status|ranking|최신|최근|오늘|어제|이번\s*주|이번\s*달|현재|지금|실시간|속보|뉴스|검색|출처|가격|환율|날씨|일정|업데이트|출시|버전|현황|순위|멤버|구성원|소속|공식\s*명칭|누구야|누구인가|설립자|대표자|202[5-9]|20[3-9]\d/i.test(query);
}
