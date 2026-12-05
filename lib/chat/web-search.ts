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

export async function searchWeb(query: string): Promise<WebSource[]> {
  const normalized = query.replace(/\s+/g, " ").trim().slice(0, 240);
  if (!normalized) return [];
  const endpoints = [
    "https://www.bing.com/search?format=rss&q=" + encodeURIComponent(normalized),
    "https://news.google.com/rss/search?q=" + encodeURIComponent(normalized + " when:30d") + "&hl=ko&gl=KR&ceid=KR:ko"
  ];
  for (const url of endpoints) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; AuraAI/1.0; +https://aura.koharu.live)", Accept: "application/rss+xml, application/xml, text/xml" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000)
      });
      if (!response.ok) continue;
      const xml = (await response.text()).slice(0, 1500000);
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
          id: results.length + 1,
          title: title.slice(0, 240),
          url: articleUrl,
          snippet: (description || (publisher ? "보도 매체: " + publisher : "검색 결과")).slice(0, 700),
          domain: domain || publisher || "검색 결과",
          publishedAt
        });
        if (results.length >= 10) break;
      }
      if (results.length) return results;
    } catch { /* try next provider */ }
  }
  return [];
}

export function isRestrictedSearchQuery(query: string) {
  return /(총기|권총|소총|탄약|총알|폭발물|폭탄|흉기|무기\s*(구매|제작|사용)|칼\s*(구매|사는|사용|제작)|마약|대마|필로폰|코카인|펜타닐|환각제|약물\s*(구매|사용)|주류|음주|술\s*(구매|사는|마시|가격)|전자담배|베이핑|액상\s*(구매|추천)|담배\s*(구매|추천)|도박|카지노|사설\s*토토|스포츠\s*베팅|불법\s*베팅|예측\s*시장|위험한\s*(챌린지|도전)|위험\s*스턴트|\b(guns?|firearms?|ammunition|weapons?|knives?|explosives?|bombs?|drugs?|cannabis|marijuana|alcohol|nicotine|vapes?|gambling|casinos?|betting|prediction market|dangerous challenge|stunt)\b)/i.test(query);
}

export function shouldSearchWeb(query: string) {
  return /latest|recent|today|current|live|news|sources?|price|exchange rate|weather|schedule|release|update|version|status|ranking|최신|최근|오늘|어제|이번\s*주|이번\s*달|현재|지금|실시간|속보|뉴스|검색|출처|가격|환율|날씨|일정|업데이트|출시|버전|현황|순위|멤버|구성원|소속|공식\\s*명칭|누구야|누구인가|설립자|대표자|202[5-9]|20[3-9]\d/i.test(query);
}
