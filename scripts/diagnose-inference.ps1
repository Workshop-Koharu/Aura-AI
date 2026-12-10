$ErrorActionPreference = 'Continue'
$root = 'C:\Users\L\Downloads\Koharu\KCS\aura-ai'
$log = Join-Path $root 'tmp-training-output\inference-route-check.log'
Start-Transcript -Path $log -Force
Set-Location $root
Write-Host '=== LOCAL ENV ENDPOINT HOSTS ONLY (SECRETS REDACTED) ===' -ForegroundColor Cyan
Get-Content '.env.local' | ForEach-Object {
  if ($_ -match '^\s*(AURA_MODEL_API_URL|NEXT_PUBLIC_SUPABASE_URL)\s*=\s*(.+)$') {
    $raw = $Matches[2].Trim().Trim('"').Trim("'")
    try { Write-Host ($Matches[1] + '=' + ([uri]$raw).Host) } catch { Write-Host ($Matches[1] + '=configured') }
  }
}
Write-Host '=== PUBLIC HEALTH ===' -ForegroundColor Cyan
try { Invoke-RestMethod 'https://aura.koharu.live/api/health' -TimeoutSec 20 | ConvertTo-Json -Depth 5 } catch { Write-Host $_.Exception.Message }
Write-Host '=== INFERENCE TUNNEL HEALTH ===' -ForegroundColor Cyan
try { Invoke-RestMethod 'https://inference.koharu.live/health' -TimeoutSec 20 | ConvertTo-Json -Depth 5 } catch { Write-Host $_.Exception.Message }
Write-Host '=== CLOUDFLARE WORKER HEALTH ===' -ForegroundColor Cyan
try { Invoke-RestMethod 'https://aura-ai-inference.codingexpertleon.workers.dev/health' -TimeoutSec 20 | ConvertTo-Json -Depth 5 } catch { Write-Host $_.Exception.Message }
Stop-Transcript
