@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-task.ps1"
if errorlevel 1 (
  echo [失败] 计划任务注册失败，请右键以管理员身份运行本脚本。
  pause
  exit /b 1
)
echo 卸载请运行 uninstall-windows.bat
pause
