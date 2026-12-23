@echo off
chcp 65001 >nul
schtasks /Delete /TN "LXMusicSourceKeeper" /F
echo 已卸载定时自愈任务。
pause
