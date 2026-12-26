@echo off
setlocal
set "launchUrl=https://i.chaoxing.com/base?cx_assistant_start=1"
set "edgePath=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%edgePath%" goto launch
set "edgePath=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
if exist "%edgePath%" goto launch
set "edgePath=%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe"
if exist "%edgePath%" goto launch
echo Microsoft Edge was not found. Please install Edge and try again.
pause
exit /b 1
:launch
start "" "%edgePath%" "%launchUrl%"
exit /b 0
