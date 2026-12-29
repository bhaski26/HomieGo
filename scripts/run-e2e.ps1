# End-to-end Playwright test runner with isolated temporary database
$ErrorActionPreference = "Stop"

$root = (Resolve-Path "$PSScriptRoot\..").Path
$e2eDb = Join-Path $env:TEMP "homiego_e2e_$(Get-Random).db"
$backendLog = Join-Path $env:TEMP "homiego_e2e_backend.log"
$backendErr = Join-Path $env:TEMP "homiego_e2e_backend_err.log"
$frontendLog = Join-Path $env:TEMP "homiego_e2e_frontend.log"
$frontendErr = Join-Path $env:TEMP "homiego_e2e_frontend_err.log"

$env:DATABASE_URL = "sqlite:///$($e2eDb -replace '\\', '/')"
$env:RATE_LIMIT_ENABLED = "false"
$env:EMAIL_BACKEND = "dev"
$env:AUTO_CREATE_TABLES = "false"
$env:CORS_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173"
$env:FRONTEND_URL = "http://localhost:5173"

New-Item -ItemType Directory -Force -Path (Join-Path $root "docs\screenshots") | Out-Null

Write-Host "Running Alembic migrations and seeding isolated E2E DB..." -ForegroundColor Cyan
Push-Location (Join-Path $root "backend")
..\.venv\Scripts\python.exe -m alembic upgrade head
..\.venv\Scripts\python.exe -m app.seed
..\.venv\Scripts\python.exe -m app.cli create-admin --email admin.audit@homiego.example.com --password AuditAdminPass123! --first-name AuditAdmin
Pop-Location

$pyExe = Join-Path $root ".venv\Scripts\python.exe"
$viteBin = Join-Path $root "node_modules\vite\bin\vite.js"

$backendProc = Start-Process -FilePath $pyExe `
  -ArgumentList "-m uvicorn app.main:app --host 0.0.0.0 --port 8000" `
  -WorkingDirectory (Join-Path $root "backend") `
  -RedirectStandardOutput $backendLog `
  -RedirectStandardError $backendErr `
  -PassThru -WindowStyle Hidden

$frontendProc = Start-Process -FilePath "node" `
  -ArgumentList "`"$viteBin`" preview --host 0.0.0.0 --port 5173 --strictPort" `
  -WorkingDirectory $root `
  -RedirectStandardOutput $frontendLog `
  -RedirectStandardError $frontendErr `
  -PassThru -WindowStyle Hidden

$exitCode = 1
try {
  $ready = $false
  for ($i = 0; $i -lt 40; $i++) {
    try {
      $b = Invoke-WebRequest -Uri "http://127.0.0.1:8000/health" -UseBasicParsing -TimeoutSec 2
      $f = Invoke-WebRequest -Uri "http://127.0.0.1:5173/" -UseBasicParsing -TimeoutSec 2
      if ($b.StatusCode -eq 200 -and $f.StatusCode -eq 200) { $ready = $true; break }
    } catch { Start-Sleep -Milliseconds 500 }
  }
  if (-not $ready) {
    Write-Host "Backend stderr:" -ForegroundColor Red
    Get-Content $backendErr -ErrorAction SilentlyContinue
    Write-Host "Frontend stderr:" -ForegroundColor Red
    Get-Content $frontendErr -ErrorAction SilentlyContinue
    throw "Servers did not become ready in time."
  }

  Write-Host "Servers ready! Running Playwright E2E suite..." -ForegroundColor Green
  npx playwright test --reporter=list
  $exitCode = $LASTEXITCODE
} finally {
  if ($backendProc -and !$backendProc.HasExited) { Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue }
  if ($frontendProc -and !$frontendProc.HasExited) { Stop-Process -Id $frontendProc.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item $e2eDb,$backendLog,$backendErr,$frontendLog,$frontendErr -ErrorAction SilentlyContinue
}

exit $exitCode
