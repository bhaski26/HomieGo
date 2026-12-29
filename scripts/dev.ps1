# Start HomieGo local development servers (Backend + Frontend) on Windows
$ErrorActionPreference = "Stop"

Write-Host "Applying database migrations..." -ForegroundColor Cyan
Push-Location "$PSScriptRoot\..\backend"
..\.venv\Scripts\python.exe -m alembic upgrade head
Pop-Location

Write-Host "Starting FastAPI backend on http://localhost:8000 ..." -ForegroundColor Green
$backend = Start-Process -FilePath "$PSScriptRoot\..\.venv\Scripts\uvicorn.exe" `
  -ArgumentList "app.main:app --reload --port 8000" `
  -WorkingDirectory "$PSScriptRoot\..\backend" `
  -PassThru

try {
  Write-Host "Starting Vite frontend on http://localhost:5173 ..." -ForegroundColor Green
  npm run dev
} finally {
  if ($backend -and !$backend.HasExited) {
    Stop-Process -Id $backend.Id -Force
  }
}
