@echo off
echo 啟動個人物品庫後端...
cd /d %~dp0
poetry run uvicorn main:app --host 0.0.0.0 --port 8000
pause
