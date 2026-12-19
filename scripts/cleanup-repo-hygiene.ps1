# MinSpa Wave 3 Repo Hygiene Cleanup (Windows PowerShell)
# Run from repo root: G:\My Drive\Project\minspa
$ErrorActionPreference = "Stop"

$junkFiles = @(
  "test-img.png",
  "debug.png",
  "upload-test.png",
  "before-upload.png",
  "test-upload.mjs",
  "server_log.txt",
  "migrate_to_nas.bat"
)

foreach ($f in $junkFiles) {
  if (Test-Path $f) {
    Remove-Item -Force $f
    Write-Host "Removed junk file: $f" -ForegroundColor Green
  }
}

if (Test-Path ".env.local") {
  Write-Warning ".env.local is present in Google Drive repo folder! Move it outside Google Drive or exclude from Drive sync, then rotate all production secrets (W1-01)."
}

git status --short
