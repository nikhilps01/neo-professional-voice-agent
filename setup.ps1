$ErrorActionPreference = "Stop"

Write-Host "Setting up NEO..." -ForegroundColor Cyan

if (-not (Test-Path "package.json")) {
    Write-Host "Run this script from the NEO project root." -ForegroundColor Red
    exit 1
}

Write-Host "Installing dependencies..."
npm install

if (-not (Test-Path "apps\api\.env")) {
    if (Test-Path "apps\api\.env.example") {
        Copy-Item "apps\api\.env.example" "apps\api\.env"
        Write-Host "Created apps/api/.env" -ForegroundColor Green
    }
}

if (-not (Test-Path "apps\web\.env")) {
    if (Test-Path "apps\web\.env.example") {
        Copy-Item "apps\web\.env.example" "apps\web\.env"
        Write-Host "Created apps/web/.env" -ForegroundColor Green
    }
}

Write-Host ""
Write-Host "Setup complete." -ForegroundColor Green
Write-Host "Add your private keys to apps/api/.env"
Write-Host "Then run: npm run dev"