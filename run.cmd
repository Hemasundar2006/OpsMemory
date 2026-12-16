@echo off
setlocal
set "PY=%~dp0.venv\Scripts\python.exe"
if not exist "%PY%" set "PY=python"
cd /d "%~dp0backend"
echo OpsMemory: http://127.0.0.1:8022/
"%PY%" -m uvicorn app:app --host 127.0.0.1 --port 8022 --env-file "%~dp0.env"
