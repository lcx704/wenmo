@echo off
chcp 65001 >nul
title 文墨灵泉 - 启动器
cd /d "%~dp0"
echo ============================================
echo   文墨灵泉  Writing Companion
echo ============================================
echo.
if not exist "dist\win-unpacked\文墨灵泉.exe" (
  echo [错误] 未找到应用本体：dist\win-unpacked\文墨灵泉.exe
  pause
  exit /b 1
)
echo 正在启动...
start "" "dist\win-unpacked\文墨灵泉.exe"
timeout /t 3 >nul
exit /b 0
