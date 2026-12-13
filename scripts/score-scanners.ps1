# Scores the timetable scanner on this PC: the full kit through the live AI
# proxy, then Mistral and Mistral OCR through a local copy of the proxy.
# Run it with score-scanners.cmd in the repo root. Your Mistral key is typed
# here only: it goes into ai-proxy/.dev.vars (ignored by git) and nowhere else.
$ErrorActionPreference = 'Continue'
Set-Location (Split-Path $PSScriptRoot -Parent)
$log = Join-Path (Get-Location) 'scanner-scores.txt'
"Scanner scores, $(Get-Date -Format 'yyyy-MM-dd HH:mm'), branch $(git branch --show-current)" | Set-Content $log

function Run-Kit($title, $cmd) {
  Write-Host "`n=== $title ===" -ForegroundColor Cyan
  "`n=== $title ===" | Add-Content $log
  cmd /c "$cmd 2>&1" | Tee-Object -FilePath $log -Append
}

$sec = Read-Host 'Paste your Mistral API key and press Enter (it will not show; press Enter alone to skip Mistral)' -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)).Trim()

Run-Kit 'Full scanner, live proxy (Gemini 3.5 first)' 'npm run test:ocr-kit:ai'

if (-not $key) {
  Write-Host "`nNo Mistral key given, so Mistral was skipped." -ForegroundColor Yellow
} else {
  $vars = 'ai-proxy\.dev.vars'
  $lines = @(); if (Test-Path $vars) { $lines = Get-Content $vars | Where-Object { $_ -notmatch '^\s*MISTRAL_API_KEY\s*=' } }
  ($lines + "MISTRAL_API_KEY=$key") | Set-Content $vars
  $key = $null
  Write-Host "`nStarting a local copy of the AI proxy (a second window opens; leave it)..." -ForegroundColor Cyan
  $w = Start-Process cmd.exe -ArgumentList '/c', 'npx wrangler@latest dev --port 8787' -WorkingDirectory (Resolve-Path 'ai-proxy') -PassThru -WindowStyle Minimized
  $ready = $false
  for ($i = 0; $i -lt 60 -and -not $ready; $i++) {
    Start-Sleep 3
    try { $h = Invoke-RestMethod 'http://127.0.0.1:8787/v1/health' -TimeoutSec 3; $ready = $h.providers.mistral -eq $true } catch { }
  }
  if (-not $ready) {
    Write-Host 'The local proxy did not start with a Mistral key in 3 minutes. Check its window for the error.' -ForegroundColor Red
    'Local proxy did not start with a Mistral key.' | Add-Content $log
  } else {
    Run-Kit 'Mistral vision (mistral-small, then pixtral)' 'npm run test:ocr-kit -- --proxy http://127.0.0.1:8787 --provider mistral'
    Run-Kit 'Mistral OCR then mistral-small' 'npm run test:ocr-kit -- --proxy http://127.0.0.1:8787 --provider mistral-ocr'
  }
  taskkill /PID $w.Id /T /F *> $null
}

Write-Host "`nDone. All scores are in scanner-scores.txt, opening it now. Paste it to Claude." -ForegroundColor Green
Start-Process notepad.exe $log
