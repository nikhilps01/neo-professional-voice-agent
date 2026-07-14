param(
    [Parameter(Mandatory=$false)]
    [string]$Message = "Update NEO project"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path ".git")) {
    Write-Host "Git repository not initialized." -ForegroundColor Red
    exit 1
}

Write-Host "Checking secret files..." -ForegroundColor Cyan

$trackedEnv = git ls-files | Select-String '(^|/)\.env$'

if ($trackedEnv) {
    Write-Host "Blocked: A .env file is being tracked by Git." -ForegroundColor Red
    Write-Host "Run: git rm --cached apps/api/.env apps/web/.env"
    exit 1
}

git status
git add .

$changes = git status --porcelain

if (-not $changes) {
    Write-Host "No changes to commit." -ForegroundColor Yellow
    exit 0
}

git commit -m $Message
git push

Write-Host "NEO pushed successfully." -ForegroundColor Green