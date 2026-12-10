const RESIDENT_ID = /(?<!\d)\d{6}\s*[-\s]?\s*[1-8]\d{6}(?!\d)/;
const EMAIL = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const KR_PHONE = /(?<!\d)01[016789][-\s]?\d{3,4}[-\s]?\d{4}(?!\d)/g;

export const PRIVACY_BLOCKED_RESPONSE = "개인 식별 정보가 포함된 답변은 제공할 수 없습니다. 민감한 정보는 공개하지 마세요.";

export function sanitizeModelOutput(value: string): { content: string; blocked: boolean } {
  if (RESIDENT_ID.test(value)) return { content: PRIVACY_BLOCKED_RESPONSE, blocked: true };
  const content = value.replace(EMAIL, "[이메일 주소]").replace(KR_PHONE, "[전화번호]");
  return { content, blocked: content !== value };
}
