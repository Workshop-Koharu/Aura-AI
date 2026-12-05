$ErrorActionPreference = 'Continue'
$project = 'C:\Users\L\Downloads\Koharu\KCS\aura-ai'
$slug = 'koharu81/aura-ai-korean-sft-v1-qwen3-1-7b-qlora'
$log = Join-Path $project 'kaggle\training\auto-inference-watch.log'
Add-Content $log "[$(Get-Date -Format o)] watcher started"
while ($true) {
  $status = (& kaggle kernels status $slug 2>&1 | Out-String).Trim()
  Add-Content $log "[$(Get-Date -Format o)] $status"
  if ($status -match 'KernelWorkerStatus.COMPLETE') { break }
  if ($status -match 'KernelWorkerStatus.ERROR|KernelWorkerStatus.CANCELLED') { Add-Content $log 'Training ended unsuccessfully; inference not started.'; exit 2 }
  Start-Sleep -Seconds 90
}
Add-Content $log "[$(Get-Date -Format o)] training complete; pushing inference kernel"
Set-Location $project
& kaggle kernels push -p .\kaggle\inference 2>&1 | Out-String | Add-Content $log
if ($LASTEXITCODE -ne 0) { Add-Content $log 'Inference push failed'; exit 3 }
Start-Sleep -Seconds 30
& kaggle kernels status koharu81/aura-ai-inference-v1 2>&1 | Out-String | Add-Content $log
