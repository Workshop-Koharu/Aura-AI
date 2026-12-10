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
  "the","and","for","with","from","that","this","what","when","where","who","how","why","about","find","search","latest","please","tell","show","news",
  "좀","찾아","찾아줘","검색","알려줘","알려","뭐야","누구야","누구인가","누구","무엇","무엇인지","어떤","관련","정보","이름","이름만","정확한","정확히","유지해서","멤버","멤버는","구성원","소속","공식","프로필","대해","대해서","현재","지금","최신","업데이트","자료","내용","정리","해줘","해"
]);
const TERM_SYNONYMS: Record<string, string[]> = {
  windows:["윈도우","윈도우즈","마이크로소프트"], 윈도우:["windows","윈도우즈","microsoft"],
  microsoft:["마이크로소프트"], iphone:["아이폰","애플"], 아이폰:["iphone","애플"],
  google:["구글"], 구글:["google"], chatgpt:["챗지피티"], 챗지피티:["chatgpt"],
  "싸이코드":["싸이 코드","psycode","psychord","psy_chord"], "네네코 마시로":["neneko mashiro","네네코마시로"], "네네코":["neneko"], "마시로":["mashiro"]
};
function queryTerms(query: string) {
  const tokens = query.toLocaleLowerCase().match(/[a-z0-9][a-z0-9._-]{1,}|[\p{Script=Hangul}]{2,}/gu) ?? [];
  const filtered = tokens
    .map(term => {
      const suffix = /(에서|으로|은|는|이|가|을|를|의|에|로|와|과)$/u.exec(term)?.[0] ?? "";
      return suffix && term.length >= suffix.length + 2 ? term.slice(0, -suffix.length) : term;
    })
    .filter(term => term.length >= 2 && !STOP_WORDS.has(term));
  return Array.from(new Set(filtered)).slice(0, 12);
}

export function matchesEntityEvidence(query: string, evidence: string) {
  const terms = queryTerms(query).filter(term =>
    !/(정확|이름|멤버|구성|명단|목록|프로필|누구|알려|검색|정보|설명|무엇|어떤)/i.test(term)
  );
  if (!terms.length) return false;
  const text = evidence.toLocaleLowerCase();
  return terms.every(term =>
    [term, ...(TERM_SYNONYMS[term] ?? [])].some(alias => text.includes(alias.toLocaleLowerCase()))
  );
}
function relevance(query: string, source: WebSource) {
  const terms = queryTerms(query);
  if (!terms.length) return 0;
  const title = source.title.toLocaleLowerCase();
  const body = (source.snippet + " " + source.domain).toLocaleLowerCase();
  const matches = terms.map(term => {
    const group = [term, ...(TERM_SYNONYMS[term] ?? [])];
    return { title: group.some(value => title.includes(value)), body: group.some(value => body.includes(value)) };
  });
  const matched = matches.filter(item => item.title || item.body).length;
  const titleMatched = matches.filter(item => item.title).length;
  const coverage = matched / terms.length;
  const titleCoverage = titleMatched / terms.length;
  const phrase = terms.join(" ");
  const exactPhrase = phrase.length > 3 && title.includes(phrase) ? 0.2 : 0;
  const rosterIntent = /멤버|구성원|lineup|roster/i.test(query);
  const rosterEvidence = rosterIntent && /(멤버|구성원|member|lineup|프로필|명단|소속)/i.test(title + " " + body) ? 0.15 : 0;
  const noisePenalty = /(할인|특가|쿠폰|구매|쇼핑|가격비교|중고|광고)/i.test(source.title) ? 0.18 : 0;
  return Math.max(0, Math.min(1, coverage * 0.65 + titleCoverage * 0.35 + exactPhrase + rosterEvidence - noisePenalty));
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
    results.push({ id: 0, title: title.slice(0, 240), url: articleUrl, snippet: (description || (publisher ? "보도 매체: " + publisher : "")).slice(0, 700), domain: domain || publisher || "검색 결과", publishedAt });
  }
  return results;
}

function htmlAttribute(tag: string, name: string) {
  return new RegExp("\\b" + name + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1", "i").exec(tag)?.[2] ?? "";
}

async function enrichSource(source: WebSource): Promise<WebSource> {
  try {
    const response = await fetch(source.url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AuraAI/1.0; +https://aura.koharu.live)", Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(3500)
    });
    if (!response.ok) return source;
    const html = (await response.text()).slice(0, 500_000);
    const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
    let description = "";
    let socialTitle = "";
    for (const tag of tags) {
      const key = (htmlAttribute(tag, "property") || htmlAttribute(tag, "name")).toLocaleLowerCase();
      const value = cleanText(htmlAttribute(tag, "content"));
      if (!description && ["og:description", "description", "twitter:description", "article:description"].includes(key)) description = value;
      if (!socialTitle && ["og:title", "twitter:title"].includes(key)) socialTitle = value;
    }
    const pageTitle = cleanText(tagValue(html, "title"));
    const article = /<article\b[^>]*>[\s\S]*?<\/article>/i.exec(html)?.[0] ?? html;
    const paragraphs = Array.from(article.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
      .map(match => cleanText(match[1]))
      .filter(text => text.length > 35)
      .slice(0, 8)
      .join(" ");
    const finalUrl = /^https:\/\//i.test(response.url) ? response.url : source.url;
    let domain = source.domain;
    try {
      const host = new URL(finalUrl).hostname.replace(/^www\./, "");
      if (host && !/(^|\.)google\.com$|(^|\.)bing\.com$/i.test(host)) domain = host;
    } catch { /* keep feed publisher */ }
    return {
      ...source,
      title: (socialTitle || pageTitle || source.title).slice(0, 240),
      url: finalUrl,
      snippet: (description || paragraphs || source.snippet).slice(0, 900),
      domain
    };
  } catch {
    return source;
  }
}

export async function searchWeb(query: string): Promise<WebSource[]> {
  const normalized = query.replace(/\s+/g, " ").trim().slice(0, 240);
  if (!normalized) return [];
  const terms = queryTerms(normalized);
  const expandedTerms = [...new Set(terms.flatMap(term => [term, ...(TERM_SYNONYMS[term] ?? [])]))].slice(0, 16);
  const rosterIntent = /멤버|구성원|lineup|roster/i.test(normalized);
  const entityTerms = terms.filter(term => !/(정확|이름|멤버|구성|명단|목록|프로필|누구|알려|검색|정보|설명|무엇|어떤)/i.test(term));
  const coreQuery = (entityTerms.length ? entityTerms : terms).join(" ");
  const rosterQuery = rosterIntent ? coreQuery + " 멤버" : "";
  const queries = [...new Set([normalized, rosterQuery, coreQuery, expandedTerms.join(" "), '"' + coreQuery + '"'])].filter(Boolean).slice(0, 5);
  const candidates: WebSource[] = [];
  const urls = queries.flatMap(searchQuery => [
    "https://news.google.com/rss/search?q=" + encodeURIComponent(searchQuery) + "&hl=ko&gl=KR&ceid=KR:ko",
    "https://www.bing.com/search?format=rss&q=" + encodeURIComponent(searchQuery)
  ]);
  const responses = await Promise.allSettled(urls.map(url => fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; AuraAI/1.0; +https://aura.koharu.live)", Accept: "application/rss+xml, application/xml, text/xml" },
    cache: "no-store", signal: AbortSignal.timeout(5500)
  })));
  for (const response of responses) {
    if (response.status !== "fulfilled" || !response.value.ok) continue;
    try {
      const parsed = parseFeed((await response.value.text()).slice(0, 1500000));
      for (const source of parsed) if (!candidates.some(item => item.url === source.url)) candidates.push(source);
    } catch { /* skip malformed feeds */ }
  }
  const minimum = terms.length <= 2 ? 0.28 : 0.24;
  const candidatesToEnrich = candidates
    .map(source => ({ source, score: relevance(normalized, source) }))
    .filter(item => item.score >= Math.max(0.12, minimum - 0.1))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
  const enriched = await Promise.all(candidatesToEnrich.map(item => enrichSource(item.source)));
  return enriched
    .map(source => ({ source, score: relevance(normalized, source) }))
    .filter(item => item.score >= minimum)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((item, index) => ({ ...item.source, id: index + 1 }));
}

export function isRestrictedSearchQuery(query: string) {
  return /(총기|권총|소총|탄약|총알|폭발물|폭탄|흉기|무기\s*(구매|제작|사용)|칼\s*(구매|사는|사용|제작)|마약|대마|필로폰|코카인|펜타닐|환각제|약물\s*(구매|사용)|주류|음주|술\s*(구매|사는|마시|가격)|전자담배|베이핑|액상\s*(구매|추천)|담배\s*(구매|추천)|도박|카지노|사설\s*토토|스포츠\s*베팅|불법\s*베팅|예측\s*시장|위험한\s*(챌린지|도전)|위험\s*스턴트|\b(guns?|firearms?|ammunition|weapons?|knives?|explosives?|bombs?|drugs?|cannabis|marijuana|alcohol|nicotine|vapes?|gambling|casinos?|betting|prediction market|dangerous challenge|stunt)\b)/i.test(query);
}
export function shouldSearchWeb(query: string) {
  return /latest|recent|today|current|live|news|sources?|price|exchange rate|weather|schedule|release|update|version|status|ranking|최신|최근|오늘|어제|이번\s*주|이번\s*달|현재|지금|실시간|속보|뉴스|검색|출처|가격|환율|날씨|일정|업데이트|출시|버전|현황|순위|멤버|구성원|소속|공식\s*명칭|누구야|누구인가|설립자|대표자|202[5-9]|20[3-9]\d/i.test(query);
}
