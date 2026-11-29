# ThinkPad X220 (Windows) — Start Daewon Today + Tailscale Funnel (Surface Web HTTPS)
# Run in PowerShell on your Windows X220:
#   powershell -ExecutionPolicy Bypass -File .\x220-server\start-windows-funnel.ps1

$ErrorActionPreference = 'Stop'
$Port = 8088
$RootDir = Split-Path -Parent $PSScriptRoot
$PreviewScript = Join-Path $RootDir 'start-preview.ps1'

Write-Host "=== [1/2] Starting Daewon Today server on http://localhost:$Port ==="
Start-Process powershell -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PreviewScript`"" -WindowStyle Minimized
Start-Sleep -Seconds 2

Write-Host "=== [2/2] Enabling Tailscale Funnel (Public HTTPS) ==="
tailscale funnel --bg $Port
Write-Host ""
Write-Host "완료! 아래 https://...ts.net 주소를 iPhone 13 mini Safari에서 열어 홈 화면에 추가하세요:"
tailscale funnel status
