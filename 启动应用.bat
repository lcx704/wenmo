@echo off
cd /d "%~dp0"
title WenMoLingQuan - Launcher

if not exist "dist\win-unpacked\文墨灵泉.exe" (
  echo [ERROR] 未找到应用本体: dist\win-unpacked\文墨灵泉.exe
  echo 请检查 dist\win-unpacked\ 目录是否存在。
  pause
  exit /b 1
)

echo ============================================
echo   文墨灵泉  WenMoLingQuan
echo ============================================
echo.
echo 正在启动应用...
start "" "dist\win-unpacked\文墨灵泉.exe" --disable-gpu --no-sandbox
timeout /t 3 >nul
exit /b 0
