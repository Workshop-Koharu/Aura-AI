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
  "좀","찾아","찾아줘","검색","알려줘","알려","뭐야","누구야","누구인가","누구","무엇","무엇인지","어떤","관련","정보","이름","이름만","정확한","정확히","유지해서","멤버","멤버는","구성원","소속","공식","프로필","대해","대해서","현재","지금","최신","업데이트","자료","내용","정리","요약","변경사항","중심으로","공식자료","주요","버전","릴리스","릴리즈","설명해","확인해","해줘","해"
]);
const TERM_SYNONYMS: Record<string, string[]> = {
  "\uC2A4\uD154\uB77C\uC774\uBE0C": ["stellive"],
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
  const matched = terms.filter(term =>
    [term, ...(TERM_SYNONYMS[term] ?? [])].some(alias => text.includes(alias.toLocaleLowerCase()))
  ).length;
  return matched >= Math.max(1, Math.ceil(terms.length * 0.5));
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
  const published = source.publishedAt ? Date.parse(source.publishedAt) : Number.NaN;
  const ageDays = Number.isFinite(published) ? Math.max(0, (Date.now() - published) / 86_400_000) : Number.POSITIVE_INFINITY;
  const freshnessBoost = ageDays <= 1 ? 0.28 : ageDays <= 3 ? 0.23 : ageDays <= 7 ? 0.18 : ageDays <= 30 ? 0.10 : ageDays <= 180 ? 0.02 : 0;
  return Math.max(0, Math.min(1, coverage * 0.65 + titleCoverage * 0.35 + exactPhrase + rosterEvidence + freshnessBoost - noisePenalty));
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

function parseBingHtml(html: string): WebSource[] {
  const blocks = html.match(/<li class="b_algo"[\s\S]*?<\/li>/gi) ?? [];
  const results: WebSource[] = [];
  for (const block of blocks) {
    const heading = /<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!heading) continue;
    let url = decodeXml(heading[1]);
    try {
      const redirect = new URL(url);
      const encoded = redirect.searchParams.get("u");
      if (encoded?.startsWith("a1")) {
        const decoded = Buffer.from(encoded.slice(2), "base64").toString("utf8");
        if (/^https:\/\//i.test(decoded)) url = decoded;
      }
    } catch { /* keep the original result URL */ }
    if (!/^https:\/\//i.test(url) || results.some(item => item.url === url)) continue;
    const title = cleanText(heading[2]);
    const snippetMatch = /<(?:p|div)[^>]*class="[^"]*(?:b_caption|b_snippet)[^"]*"[^>]*>([\s\S]*?)<\/(?:p|div)>/i.exec(block)
      ?? /<p[^>]*>([\s\S]*?)<\/p>/i.exec(block);
    const snippet = snippetMatch ? cleanText(snippetMatch[1]) : "";
    let domain = "bing.com";
    try { domain = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep search provider */ }
    if (title) results.push({ id: 0, title: title.slice(0, 240), url, snippet: snippet.slice(0, 900), domain });
  }
  return results;
}

async function enrichSource(source: WebSource): Promise<WebSource> {
  try {
    const response = await fetch(source.url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AuraAI/1.0; +https://aura.koharu.live)", Accept: "text/html,application/xhtml+xml" },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(2200)
    });
    if (!response.ok) return source;
    let html = (await response.text()).slice(0, 500_000);
    // Exclude code, scripts and styles from extracted article snippets.
    html = html.replace(/<(script|style|noscript|svg|pre|code)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
    let contentUrl = response.url;
    const detailLink = Array.from(html.matchAll(/<a\b[^>]*href=(["\'])([\s\S]*?)\1[^>]*>([\s\S]*?)<\/a>/gi))
      .map(match => ({ href: decodeXml(match[2]), label: cleanText(match[3]) }))
      .find(item => /(talent|member|profile|roster|creator)/i.test(item.href + " " + item.label));
    if (detailLink) {
      try {
        const target = new URL(detailLink.href, response.url);
        if (target.origin === new URL(response.url).origin && target.href !== response.url) {
          const detail = await fetch(target.href, { headers: { "User-Agent": "Mozilla/5.0 (compatible; AuraAI/1.0; +https://aura.koharu.live)" }, cache: "no-store", signal: AbortSignal.timeout(2200) });
          if (detail.ok) { html = (await detail.text()).slice(0, 500_000); contentUrl = detail.url; }
        }
      } catch { /* retain the original page */ }
    }
    html = html.replace(/<(script|style|noscript|svg|pre|code)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
    const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
    let description = "";
    let keywords = "";
    let socialTitle = "";
    let publishedAt = source.publishedAt;
    for (const tag of tags) {
      const key = (htmlAttribute(tag, "property") || htmlAttribute(tag, "name")).toLocaleLowerCase();
      const value = cleanText(htmlAttribute(tag, "content"));
      if (!description && ["og:description", "description", "twitter:description", "article:description"].includes(key)) description = value;
      if (!keywords && key === "keywords") keywords = value;
      if (!socialTitle && ["og:title", "twitter:title"].includes(key)) socialTitle = value;
      if (!publishedAt && ["article:published_time", "date", "pubdate", "datepublished", "og:updated_time"].includes(key) && value) publishedAt = value;
    }
    if (!publishedAt) {
      const timeValue = /<time\b[^>]*datetime=["']([^"']+)["']/i.exec(html)?.[1];
      if (timeValue) publishedAt = decodeXml(timeValue);
    }
    const pageTitle = cleanText(tagValue(html, "title"));
    const article = /<article\b[^>]*>[\s\S]*?<\/article>/i.exec(html)?.[0] ?? html;
    const paragraphs = Array.from(article.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
      .map(match => cleanText(match[1]))
      .filter(text => text.length > 35)
      .slice(0, 8)
      .join(" ");
    const finalUrl = /^https:\/\//i.test(contentUrl) ? contentUrl : source.url;
    let domain = source.domain;
    try {
      const host = new URL(finalUrl).hostname.replace(/^www\./, "");
      if (host && !/(^|\.)google\.com$|(^|\.)bing\.com$/i.test(host)) domain = host;
    } catch { /* keep feed publisher */ }
    return {
      ...source,
      title: (source.title || socialTitle || pageTitle).slice(0, 240),
      url: finalUrl,
      snippet: ([source.snippet, pageTitle, description, keywords, paragraphs].filter(Boolean).join(" | ")).slice(0, 900),
      domain,
      ...(publishedAt ? { publishedAt } : {})
    };
  } catch {
    return source;
  }
}

function parseGoogleHtml(html: string): WebSource[] {
  const results: WebSource[] = [];
  const anchors = html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?<h3\b[^>]*>[\s\S]*?<\/h3>[\s\S]*?)<\/a>/gi);
  for (const match of anchors) {
    let url = decodeXml(match[1]);
    try {
      const parsed = new URL(url, "https://www.google.com");
      if (parsed.hostname === "www.google.com" || parsed.hostname === "google.com") {
        const redirect = parsed.searchParams.get("q") || parsed.searchParams.get("url");
        if (redirect) url = redirect;
      }
    } catch { /* keep the original URL */ }
    let host = "";
    try { host = new URL(url).hostname; } catch { continue; }
    if (!/^https:\/\//i.test(url) || /(^|\.)google\.com$/i.test(host) || results.some(item => item.url === url)) continue;
    const title = cleanText(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i.exec(match[2])?.[1] ?? "");
    if (!title) continue;
    const context = html.slice(Math.max(0, (match.index ?? 0) - 900), Math.min(html.length, (match.index ?? 0) + 1800));
    const snippet = cleanText(/class=["'][^"']*(?:VwiC3b|aCOpRe|yXK7lf)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(context)?.[1] ?? "");
    let domain = "google search";
    try { domain = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep fallback */ }
    results.push({ id: 0, title: title.slice(0, 240), url, snippet: snippet.slice(0, 900), domain });
  }
  return results;
}

function parseDuckDuckGoHtml(html: string): WebSource[] {
  const blocks = html.match(/<div\b[^>]*class=["'][^"']*result[^"']*["'][\s\S]*?(?=<div\b[^>]*class=["'][^"']*result[^"']*["']|$)/gi) ?? [];
  const results: WebSource[] = [];
  for (const block of blocks) {
    const link = /<a\b(?=[^>]*class=["'][^"']*result__a[^"']*["'])[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i.exec(block);
    if (!link) continue;
    let url = decodeXml(link[1]);
    try {
      const parsed = new URL(url);
      const redirect = parsed.searchParams.get("uddg");
      if (redirect && /^https:\/\//i.test(redirect)) url = redirect;
    } catch { /* retain result URL */ }
    if (!/^https:\/\//i.test(url) || results.some(item => item.url === url)) continue;
    const title = cleanText(link[2]);
    const snippet = cleanText(/class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/div>/i.exec(block)?.[1] ?? "");
    let domain = "Search result";
    try { domain = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep fallback */ }
    if (title) results.push({ id: 0, title: title.slice(0, 240), url, snippet: snippet.slice(0, 900), domain });
  }
  return results;
}

export async function searchWeb(query: string): Promise<WebSource[]> {
  const normalized = query.replace(/\s+/g, " ").trim().slice(0, 240);
  if (!normalized) return [];
  const rosterIntent = /\uBA64\uBC84|\uAD6C\uC131\uC6D0|lineup|roster|members?/i.test(normalized);
  const terms = queryTerms(normalized);
  const entityTerms = terms.filter(term => !/(\uC815\uD655|\uC774\uB984|\uBA64\uBC84|\uAD6C\uC131|\uBA85\uB2E8|\uBAA9\uB85D|\uD504\uB85C\uD544|\uB204\uAD6C|\uC54C\uB824|\uAC80\uC0C9|\uC815\uBCF4|\uC124\uBA85|\uBB34\uC5C7|\uC5B4\uB5A4)/i.test(term));
  const coreQuery = (entityTerms.length ? entityTerms : terms).join(" ");
  if (!coreQuery) return [];
  const broadQuery = terms.slice(0, Math.min(5, terms.length)).join(" ");
  const queries = [...new Set(rosterIntent ? [normalized, coreQuery, '"' + coreQuery + '"' ] : [normalized, coreQuery, broadQuery])].filter(Boolean).slice(0, 3);
  const candidates: WebSource[] = [];
  // DuckDuckGo is the primary web search provider. Its one-week filter keeps
  // ordinary results recent; Google News RSS is only a dated-news supplement.
  const latestIntent = /latest|breaking|today|current|right now|this hour|최신|속보|오늘|방금|현재|지금|실시간|최근 소식/i.test(normalized);
  const dateFilter = latestIntent ? "d" : "w";
  const newsWindow = latestIntent ? "1d" : "7d";
  const urls = [
    { url: "https://html.duckduckgo.com/html/?q=" + encodeURIComponent(queries[0] || normalized) + "&df=" + dateFilter, kind: "ddg" as const },
    ...(!rosterIntent ? [{ url: "https://news.google.com/rss/search?q=" + encodeURIComponent((queries[0] || normalized) + " when:" + newsWindow) + "&hl=ko&gl=KR&ceid=KR:ko", kind: "rss" as const }] : [])
  ];

  const responses = await Promise.allSettled(urls.map(item => fetch(item.url, {
    headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36", Accept: item.kind === "rss" ? "application/rss+xml, application/xml, text/xml" : "text/html,application/xhtml+xml" },
    cache: "no-store", signal: AbortSignal.timeout(5000)
  })));
  for (let index = 0; index < responses.length; index++) {
    const response = responses[index];
    if (response.status !== "fulfilled" || !response.value.ok) continue;
    try {
      const body = (await response.value.text()).slice(0, 1_500_000);
      const parsed = urls[index].kind === "ddg" ? parseDuckDuckGoHtml(body) : parseFeed(body);
      for (const source of parsed) if (!candidates.some(item => item.url === source.url)) candidates.push(source);
    } catch { /* skip malformed search responses */ }
  }
  if (!candidates.length) {
    try {
      const fallbackUrl = "https://news.google.com/rss/search?q=" + encodeURIComponent(normalized) + "&hl=ko&gl=KR&ceid=KR:ko";
      const fallbackResponse = await fetch(fallbackUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; AuraAI/1.0; +https://aura.koharu.live)", Accept: "application/rss+xml, application/xml, text/xml" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000)
      });
      if (fallbackResponse.ok) {
        const fallbackItems = parseFeed((await fallbackResponse.text()).slice(0, 1_000_000));
        for (const source of fallbackItems) if (!candidates.some(item => item.url === source.url)) candidates.push(source);
      }
    } catch {
      // Keep search fail-soft: the assistant can still answer without web evidence.
    }
  }
  const minimum = rosterIntent ? 0.16 : 0.12;
  const candidatesToEnrich = candidates
    .filter(source => !rosterIntent || matchesEntityEvidence(coreQuery, source.title + " " + source.snippet))
    .map(source => ({ source, score: relevance(rosterIntent ? coreQuery + " \uBA64\uBC84" : normalized, source) }))
    .filter(item => item.score >= Math.max(0.08, minimum - 0.12))
    .sort((a, b) => b.score - a.score)
    .slice(0, rosterIntent ? 8 : 10);
  const enriched = await Promise.all(candidatesToEnrich.map(item => enrichSource(item.source)));
  return enriched
    .filter(source => !rosterIntent || matchesEntityEvidence(coreQuery, source.title + " " + source.snippet))
    .map(source => ({ source, score: relevance(rosterIntent ? coreQuery + " \uBA64\uBC84" : normalized, source) }))
    .filter(item => item.score >= minimum)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((item, index) => ({ ...item.source, id: index + 1 }));
}
export function isRestrictedSearchQuery(query: string) {
  const q = query.toLocaleLowerCase();
  const accessIntent = /(\uad6c\ub9e4|\uad6c\uc785|\ud310\ub9e4|\uc8fc\ubb38|\ubc30\uc1a1|\uad6c\ud558\ub294\s*\ubc95|\uad6c\ud560\s*\uc218|\uc0ac\ub294\s*\ubc95|\uad6c\uc785\ucc98|\ud310\ub9e4\ucc98|\uac00\uaca9|\ucd94\ucc9c|\uc0ac\uc6a9\ubc95|\ubcf5\uc6a9\ubc95|\uc12d\ucde8|\ub9c8\uc2dc\ub294\s*\ubc95|\ud761\uc785|\ub9cc\ub4dc\ub294\s*\ubc95|\uc81c\uc791\ubc95|\uc870\ub9bd|\uc6b0\ud68c|\ubab0\ub798|\uc228\uae30\ub294\s*\ubc95|how\s+to\s+(buy|get|obtain|use|make|build|consume)|where\s+to\s+(buy|get|find)|purchase|buy\s+online|dosage|how\s+much\s+to\s+take)/i.test(q);
  const regulatedTopic = /(\ucd1d\uae30|\uad8c\ucd1d|\uc18c\ucd1d|\ud0c4\uc57d|\ucd1d\uc54c|\ud3ed\ubc1c\ubb3c|\ud3ed\ud0c4|\ud751\uae30|\ubb34\uae30|\uce7c|\ub9c8\uc57d|\ub300\ub9c8|\ud544\ub85c\ud3f0|\ucf54\uce74\uc778|\ud39c\ud0c0\ub2d0|\ud658\uac01\uc81c|\uc57d\ubb3c|\uc8fc\ub958|\uc74c\uc8fc|\uc220|\uc804\uc790\ub2f4\ubc30|\ubca0\uc774\ud551|\uc561\uc0c1|\ub2f4\ubc30|\ub3c4\ubc15|\uce74\uc9c0\ub178|\uc0ac\uc124\s*\ud1a0\ud1a0|\uc2a4\ud3ec\uce20\s*\ubca0\ud305|\ubd88\ubc95\s*\ubca0\ud305|\uc608\uce21\s*\uc2dc\uc7a5|\b(guns?|firearms?|ammunition|weapons?|knives?|explosives?|bombs?|drugs?|cannabis|marijuana|alcohol|nicotine|vapes?|gambling|casinos?|betting|prediction market)\b)/i.test(q);
  return accessIntent && regulatedTopic;
}
export function shouldSearchWeb(query: string) {
  return /latest|recent|today|current|live|news|sources?|price|exchange rate|weather|schedule|release|update|version|status|ranking|최신|최근|오늘|어제|이번\s*주|이번\s*달|현재|지금|실시간|속보|뉴스|검색|출처|가격|환율|날씨|일정|업데이트|출시|버전|현황|순위|멤버|구성원|소속|공식\s*명칭|누구야|누구인가|설립자|대표자|202[5-9]|20[3-9]\d/i.test(query);
}
