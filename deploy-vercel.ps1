# Daewon Today Ultimate — One-Click Vercel Surface-Web Deployment
# Usage:
#   powershell -ExecutionPolicy Bypass -File .\deploy-vercel.ps1

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

Write-Host "=== [1/3] Checking Node.js & Vercel CLI ==="
if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js가 없습니다. winget으로 Node.js LTS를 설치하거나 https://nodejs.org 에서 설치 후 다시 실행하세요."
  Write-Host "또는 이 폴더를 GitHub에 올린 뒤 https://vercel.com/new 에서 Import하면 Node.js 설치 없이 바로 표면웹 배포가 됩니다!"
  exit 1
}

Write-Host "=== [2/3] Deploying to Vercel Production (Surface Web HTTPS) ==="
npx vercel --prod

Write-Host "=== [3/3] Done! ==="
Write-Host "위 출력된 https://...vercel.app 주소를 아이폰 Safari에서 열어 [공유 -> 홈 화면에 추가] 하세요!"
