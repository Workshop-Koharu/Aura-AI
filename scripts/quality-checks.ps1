$ErrorActionPreference = 'Continue'
$root = 'C:\Users\L\Downloads\Koharu\KCS\aura-ai'
$log = Join-Path $root 'tmp-training-output\quality-checks.log'
Start-Transcript -Path $log -Force
Set-Location $root
$checks = @(
  @{ Name = 'TypeScript'; Command = { pnpm exec tsc --noEmit } },
  @{ Name = 'ESLint'; Command = { pnpm lint } },
  @{ Name = 'Dataset validator'; Command = { python ml/validate_dataset.py } },
  @{ Name = 'Python compile'; Command = { python -m compileall -q ml } },
  @{ Name = 'Cloudflare Worker syntax'; Command = { node --check cloudflare\aura-ai-inference\worker.js } },
  @{ Name = 'Next.js production build'; Command = { pnpm build } }
)
$failed = @()
foreach ($check in $checks) {
  Write-Host ("=== " + $check.Name + " ===") -ForegroundColor Cyan
  & $check.Command
  if ($LASTEXITCODE -ne 0) {
    $failed += $check.Name
    Write-Host ("FAILED: " + $check.Name) -ForegroundColor Red
  } else {
    Write-Host ("PASSED: " + $check.Name) -ForegroundColor Green
  }
}
Write-Host '=== SUMMARY ===' -ForegroundColor Cyan
if ($failed.Count) { Write-Host ("FAILED: " + ($failed -join ', ')) -ForegroundColor Red } else { Write-Host 'ALL CHECKS PASSED' -ForegroundColor Green }
git status --short
Stop-Transcript
