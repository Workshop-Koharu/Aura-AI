# Aura MCP 및 CLI

## 사전 조건
- Node.js 20 이상
- Aura 로컬 게이트웨이가 실행 중이어야 합니다.
- 게이트웨이 비밀 키는 환경 변수로만 전달합니다. 저장소나 MCP 설정 파일에 직접 기록하지 마세요.

PowerShell 예시:

```powershell
$env:AURA_GATEWAY_URL = "http://127.0.0.1:8000"
$env:AURA_GATEWAY_SECRET = (Get-Content ".\kaggle\runtime-private\gateway_secret.txt" -Raw).Trim()
```

원격 클라이언트는 게이트웨이 운영자가 허용한 HTTPS 주소를 AURA_GATEWAY_URL에 지정할 수 있습니다. 인증 토큰은 비밀로 관리하세요.

## CLI

```powershell
node .\bin\aura.mjs health
node .\bin\aura.mjs models
node .\bin\aura.mjs chat "한국어로 인사해 줘"
```

CLI는 기본적으로 로컬 게이트웨이를 사용하며 OpenAI 호환 채팅 완료 API를 호출합니다.

## MCP 서버

MCP 클라이언트 설정 예시:

```json
{
  "mcpServers": {
    "aura": {
      "command": "node",
      "args": ["C:/path/to/aura-ai/tools/aura-mcp.mjs"],
      "env": {
        "AURA_GATEWAY_URL": "http://127.0.0.1:8000",
        "AURA_GATEWAY_SECRET": "<환경 변수로 안전하게 주입>"
      }
    }
  }
}
```

제공 도구:
- `aura_chat`: Aura에 질문하고 답변 받기
- `aura_models`: 사용 가능한 텍스트·비전 모델 조회
- `aura_health`: 게이트웨이 상태 확인

MCP는 표준 도구 호출 인터페이스를 사용합니다. 실행 전 사용자 승인과 연결된 클라이언트의 권한 정책을 유지하세요.
