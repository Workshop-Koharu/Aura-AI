$ErrorActionPreference = "Stop"

$Project = "C:\Users\L\Downloads\Koharu\KCS\aura-ai"
$TrainingKernel = "koharu81/aura-ai-korean-sft-v1-qwen3-1-7b-qlora"
$InferenceKernel = "koharu81/aura-ai-inference-v1"
$AdapterDataset = "koharu81/aura-qwen3-1-7b-ko-lora"
$Log = Join-Path $Project "kaggle\training\auto-inference-watch.log"
$Stage = Join-Path $Project "tmp-training-output\adapter-publish"
$Output = Join-Path $Project "tmp-training-output\training-artifact"

function Write-Log([string]$Message) {
  if (Test-Path -LiteralPath $Log) {
    $file = Get-Item -LiteralPath $Log
    if ($file.Length -gt 1MB) {
      for ($index = 3; $index -ge 1; $index--) {
        $source = if ($index -eq 1) { $Log } else { "$Log.$($index - 1)" }
        $target = "$Log.$index"
        if (Test-Path -LiteralPath $source) {
          if (Test-Path -LiteralPath $target) { Remove-Item -LiteralPath $target -Force }
          Move-Item -LiteralPath $source -Destination $target
        }
      }
    }
  }
  Add-Content -LiteralPath $Log -Value "[$(Get-Date -Format o)] $Message"
}

function Get-KernelStatus {
  $result = (& kaggle kernels status $TrainingKernel 2>&1 | Out-String).Trim()
  Write-Log "Training status: $result"
  return $result
}

Set-Location $Project
Write-Log "Artifact-gated inference watcher started."

while ($true) {
  $status = Get-KernelStatus

  if ($status -match "KernelWorkerStatus\.COMPLETE") { break }
  if ($status -match "KernelWorkerStatus\.ERROR|KernelWorkerStatus\.CANCELLED") {
    Write-Log "Training ended unsuccessfully. Inference deployment was blocked."
    exit 2
  }

  Start-Sleep -Seconds 90
}

Write-Log "Training completed. Downloading kernel output."
if (Test-Path -LiteralPath $Output) { Remove-Item -LiteralPath $Output -Recurse -Force }
New-Item -ItemType Directory -Path $Output -Force | Out-Null
& kaggle kernels output $TrainingKernel --path $Output 2>&1 | ForEach-Object { Write-Log "$_" }
if ($LASTEXITCODE -ne 0) {
  Write-Log "Training output download failed. Inference deployment was blocked."
  exit 3
}

$config = Get-ChildItem -LiteralPath $Output -Recurse -File -Filter "adapter_config.json" | Select-Object -First 1
$weights = Get-ChildItem -LiteralPath $Output -Recurse -File -Filter "adapter_model.safetensors" | Select-Object -First 1
if (-not $config -or -not $weights) {
  Write-Log "Required adapter files were not found. Inference deployment was blocked."
  exit 4
}

if (Test-Path -LiteralPath $Stage) { Remove-Item -LiteralPath $Stage -Recurse -Force }
New-Item -ItemType Directory -Path $Stage -Force | Out-Null
$modelDirectory = $config.DirectoryName
Get-ChildItem -LiteralPath $modelDirectory -File | Copy-Item -Destination $Stage -Force
if (-not (Test-Path (Join-Path $Stage "adapter_config.json")) -or
    -not (Test-Path (Join-Path $Stage "adapter_model.safetensors"))) {
  Write-Log "Adapter staging validation failed."
  exit 5
}

$metadata = @{
  title = "Aura Qwen3 1.7B Korean LoRA Adapter"
  id = $AdapterDataset
  licenses = @(@{ name = "Apache-2.0" })
  description = "Private fine-tuned QLoRA adapter for Aura AI. Requires the Qwen/Qwen3-1.7B base model."
} | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText((Join-Path $Stage "datasets-metadata.json"), $metadata, [System.Text.UTF8Encoding]::new($false))

Write-Log "Publishing verified adapter dataset."
& kaggle datasets status $AdapterDataset *> $null
if ($LASTEXITCODE -eq 0) {
  & kaggle datasets version -p $Stage -m "Update Aura fine-tuned adapter" -r zip 2>&1 | ForEach-Object { Write-Log "$_" }
} else {
  & kaggle datasets create -p $Stage -r zip 2>&1 | ForEach-Object { Write-Log "$_" }
}
if ($LASTEXITCODE -ne 0) {
  Write-Log "Adapter dataset publication failed. Inference deployment was blocked."
  exit 6
}

$metadataPath = Join-Path $Project "kaggle\inference\kernel-metadata.json"
$kernelMetadata = Get-Content -LiteralPath $metadataPath -Raw | ConvertFrom-Json
$kernelMetadata.dataset_sources = @("koharu81/aura-ai-runtime-v1", $AdapterDataset)
[System.IO.File]::WriteAllText($metadataPath, ($kernelMetadata | ConvertTo-Json -Depth 8), [System.Text.UTF8Encoding]::new($false))

& git add kaggle/inference/kernel-metadata.json
& git commit -m "Attach verified Aura fine-tuned adapter to inference kernel"
if ($LASTEXITCODE -eq 0) {
  & git push origin main 2>&1 | ForEach-Object { Write-Log "$_" }
  if ($LASTEXITCODE -ne 0) {
    Write-Log "Git push failed. Inference kernel will not be pushed."
    exit 7
  }
}

Write-Log "Pushing inference kernel with runtime and verified adapter datasets."
& kaggle kernels push -p .\kaggle\inference 2>&1 | ForEach-Object { Write-Log "$_" }
if ($LASTEXITCODE -ne 0) {
  Write-Log "Inference kernel push failed."
  exit 8
}

Start-Sleep -Seconds 30
& kaggle kernels status $InferenceKernel 2>&1 | ForEach-Object { Write-Log "$_" }
Write-Log "Inference kernel submitted. Check Kaggle output for INFERENCE_READY before considering the API healthy."
