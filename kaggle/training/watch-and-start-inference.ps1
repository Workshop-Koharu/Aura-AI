$ErrorActionPreference = "Stop"
$Project = "C:\Users\L\Downloads\Koharu\KCS\aura-ai"
$TrainingKernel = "koharu81/aura-ai-korean-sft-v2-mistral-7b-lora"
$Output = Join-Path $Project "tmp-training-output\mistral-artifact"
$Log = Join-Path $Project "kaggle\training\mistral-artifact-watch.log"
function Write-Log([string]$Message) {
  Add-Content -LiteralPath $Log -Value "[$(Get-Date -Format o)] $Message"
}
Set-Location $Project
Write-Log "Mistral adapter artifact watcher started."
while ($true) {
  $status = (& kaggle kernels status $TrainingKernel 2>&1 | Out-String).Trim()
  Write-Log "Training status: $status"
  if ($status -match "KernelWorkerStatus\.COMPLETE") { break }
  if ($status -match "KernelWorkerStatus\.ERROR|KernelWorkerStatus\.CANCELLED") {
    Write-Log "Training ended unsuccessfully; no adapter will be published."
    exit 2
  }
  Start-Sleep -Seconds 90
}
if (Test-Path -LiteralPath $Output) { Remove-Item -LiteralPath $Output -Recurse -Force }
New-Item -ItemType Directory -Path $Output -Force | Out-Null
& kaggle kernels output $TrainingKernel --path $Output 2>&1 | ForEach-Object { Write-Log "$_" }
if ($LASTEXITCODE -ne 0) { Write-Log "Output download failed."; exit 3 }
$config = Get-ChildItem -LiteralPath $Output -Recurse -File -Filter "adapter_config.json" | Select-Object -First 1
$weights = Get-ChildItem -LiteralPath $Output -Recurse -File -Filter "adapter_model.safetensors" | Select-Object -First 1
if (-not $config -or -not $weights) { Write-Log "Adapter files are missing."; exit 4 }
$adapter = Get-Content -LiteralPath $config.FullName -Raw | ConvertFrom-Json
if ($adapter.model_type -ne "mistral") { Write-Log "Adapter model_type is not mistral."; exit 5 }
if ([int]$adapter.r -gt 32) { Write-Log "Adapter rank exceeds Workers AI limit."; exit 6 }
if ($weights.Length -ge 300MB) { Write-Log "Adapter weights exceed Workers AI size limit."; exit 7 }
Write-Log "CLOUDFLARE_ADAPTER_READY config=$($config.FullName) weights=$($weights.FullName) size=$($weights.Length) rank=$($adapter.r)"
