@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在推送到 https://github.com/wuhui8201/lx-music-autosource.git
echo 首次使用会弹出 GitHub 登录窗口，请在浏览器中授权 Git Credential Manager。
echo.
git remote set-url origin "https://github.com:443/wuhui8201/lx-music-autosource.git"
git push -u origin main
if errorlevel 1 (
  echo.
  echo [失败] 推送未完成，请确认已登录 GitHub 且有该仓库写权限。
  pause
  exit /b 1
)
echo.
echo [成功] 已推送！在线入口地址：
echo https://raw.githubusercontent.com/wuhui8201/lx-music-autosource/main/custom-source.js
echo 国内加速地址：
echo https://cdn.jsdelivr.net/gh/wuhui8201/lx-music-autosource@main/custom-source.js
pause
