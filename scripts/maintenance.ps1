param(
  [switch]$Apply,
  [int]$CacheTtlDays = 14,
  [int]$TempTtlDays = 14,
  [int]$LogTtlDays = 30,
  [int]$MaxNextCacheMB = 512
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Now = Get-Date
$Actions = [System.Collections.Generic.List[object]]::new()

function Get-DirectoryBytes([string]$Path) {
  if (-not (Test-Path -LiteralPath $Path)) { return [int64]0 }
  $sum = (Get-ChildItem -LiteralPath $Path -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
  if ($null -eq $sum) { return [int64]0 }
  return [int64]$sum
}

function Add-CleanupCandidate([string]$Path, [string]$Reason, [bool]$Eligible) {
  if (-not (Test-Path -LiteralPath $Path)) { return }
  $item = Get-Item -LiteralPath $Path -Force
  $bytes = if ($item.PSIsContainer) { Get-DirectoryBytes $Path } else { [int64]$item.Length }
  $Actions.Add([pscustomobject]@{
    Path = $Path
    Reason = $Reason
    SizeMB = [math]::Round($bytes / 1MB, 2)
    Eligible = $Eligible
  })
}

$nextCache = Join-Path $ProjectRoot ".next\cache"
if (Test-Path -LiteralPath $nextCache) {
  $bytes = Get-DirectoryBytes $nextCache
  $latestFile = Get-ChildItem -LiteralPath $nextCache -Recurse -File -Force -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  $expired = $latestFile -and $latestFile.LastWriteTime -lt $Now.AddDays(-$CacheTtlDays)
  $oversized = $bytes -gt ($MaxNextCacheMB * 1MB)
  if ($expired -or $oversized) {
    Add-CleanupCandidate $nextCache "Next.js cache expired or exceeds size cap" $true
  }
}

$tempRoot = Join-Path $ProjectRoot "tmp-training-output"
if (Test-Path -LiteralPath $tempRoot) {
  Get-ChildItem -LiteralPath $tempRoot -Recurse -File -Force -ErrorAction SilentlyContinue |
    Where-Object {
      $_.LastWriteTime -lt $Now.AddDays(-$TempTtlDays) -and
      $_.FullName -notmatch '[\\/](adapter-publish|training-artifact)[\\/]' -and
      $_.Extension -notin @(".safetensors", ".bin", ".pt", ".pth")
    } |
    ForEach-Object { Add-CleanupCandidate $_.FullName "Temporary output older than TTL" $true }
}

$kaggleRoot = Join-Path $ProjectRoot "kaggle"
if (Test-Path -LiteralPath $kaggleRoot) {
  Get-ChildItem -LiteralPath $kaggleRoot -Directory -Recurse -Force -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -match '^run\d+-output$' } |
    ForEach-Object {
      Get-ChildItem -LiteralPath $_.FullName -File -Filter "*.log" -Force -ErrorAction SilentlyContinue |
        Where-Object { $_.LastWriteTime -lt $Now.AddDays(-$LogTtlDays) } |
        ForEach-Object { Add-CleanupCandidate $_.FullName "Historical Kaggle log older than TTL" $true }
    }
}

$hfDatasetCache = Join-Path $env:USERPROFILE ".cache\huggingface\datasets"
if (Test-Path -LiteralPath $hfDatasetCache) {
  Get-ChildItem -LiteralPath $hfDatasetCache -Directory -Force -ErrorAction SilentlyContinue |
    Where-Object { $_.LastWriteTime -lt $Now.AddDays(-30) } |
    ForEach-Object { Add-CleanupCandidate $_.FullName "Hugging Face dataset cache older than 30 days" $true }
}

Write-Output "Aura maintenance report"
Write-Output ("Mode: " + $(if ($Apply) { "APPLY" } else { "DRY RUN" }))
Write-Output "Protected: user data, Supabase data, training JSONL, Kaggle notebooks, latest outputs, runtime credentials, model weights, adapters and Git history"
$Actions | Format-Table Path,Reason,SizeMB,Eligible -AutoSize

if (-not $Apply) {
  Write-Output "No files were deleted. Re-run with -Apply after reviewing this report."
  exit 0
}

foreach ($action in $Actions) {
  if (-not $action.Eligible) { continue }
  $resolved = [System.IO.Path]::GetFullPath($action.Path)
  $projectPrefix = [System.IO.Path]::GetFullPath($ProjectRoot) + [System.IO.Path]::DirectorySeparatorChar
  $hfPrefix = [System.IO.Path]::GetFullPath($hfDatasetCache) + [System.IO.Path]::DirectorySeparatorChar
  if (-not ($resolved.StartsWith($projectPrefix, [System.StringComparison]::OrdinalIgnoreCase) -or
            $resolved.StartsWith($hfPrefix, [System.StringComparison]::OrdinalIgnoreCase))) {
    throw "Refusing to delete a path outside approved cache roots."
  }
  if ($action.Path -eq $nextCache) {
    Get-ChildItem -LiteralPath $nextCache -Force | Remove-Item -Recurse -Force
  } else {
    Remove-Item -LiteralPath $action.Path -Force -Recurse
  }
  Write-Output ("Removed: " + $action.Path + " (" + $action.SizeMB + " MB)")
}

Write-Output "Maintenance completed."
