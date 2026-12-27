const RESIDENT_ID = /(?<!\d)\d{6}\s*[-\s]?\s*[1-8]\d{6}(?!\d)/;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const KR_PHONE = /(?<!\d)01[016789][-\s]?\d{3,4}[-\s]?\d{4}(?!\d)/g;

export const PRIVACY_BLOCKED_RESPONSE = "\uAC1C\uC778 \uC2DD\uBCC4 \uC815\uBCF4\uAC00 \uD3EC\uD568\uB41C \uB2F5\uBCC0\uC740 \uC81C\uACF5\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uBBFC\uAC10\uD55C \uC815\uBCF4\uB294 \uACF5\uAC1C\uD558\uC9C0 \uB9C8\uC138\uC694.";

function normalizeBreakTags(value: string) {
  return value.split(/(\`\`\`[\s\S]*?\`\`\`|~~~[\s\S]*?~~~)/g)
    .map((part, index) => index % 2 === 1 ? part : part
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/&lt;br\s*\/?&gt;/gi, "\n")
      .replace(/&#0*60;\s*br\s*\/?\s*&gt;/gi, "\n"))
    .join("");
}

export function sanitizeModelOutput(value: string): { content: string; blocked: boolean } {
  if (RESIDENT_ID.test(value)) return { content: PRIVACY_BLOCKED_RESPONSE, blocked: true };
  const normalized = normalizeBreakTags(value);
  const redacted = normalized.replace(EMAIL, "[\uC774\uBA54\uC77C \uC8FC\uC18C]").replace(KR_PHONE, "[\uC804\uD654\uBC88\uD638]");
  const content = redacted.replace(/^\s{0,3}#{1,6}\s*\uB2F5\uBCC0\s*(?:\r?\n)+/i, "").trimStart();
  return { content, blocked: redacted !== normalized };
}
