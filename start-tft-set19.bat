@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo [TFT 세트 19: 프리즘 투어] 로컬 웹 게임 서버를 시작합니다 (http://localhost:5180) ...
start "" "http://localhost:5180"
call npm.cmd run dev
pause
