@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js bulunamadi. https://nodejs.org adresinden kurup tekrar deneyin. & pause & exit /b 1)
node serve.mjs
pause
