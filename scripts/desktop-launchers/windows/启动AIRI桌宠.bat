@echo off
cd /d %~dp0\..\..\..
pnpm -F @proj-airi/stage-tamagotchi dev
pause
