@echo off
rem Liga o MuseCall Bot. Deixe esta janela aberta: fechou, o bot sai do ar.
cd /d "%~dp0"
if not exist node_modules (
  echo Instalando o que o bot precisa...
  call npm install --no-fund --no-audit
)
node musecall-bot.mjs
pause
