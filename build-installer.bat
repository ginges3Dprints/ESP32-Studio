@echo off
cd /d "%~dp0"
echo Building the ESP32 Studio installer. This needs Node.js and an internet connection.
call npm install
if errorlevel 1 goto fail
call npm run dist
if errorlevel 1 goto fail
echo.
echo Done. The installer is in the "dist" folder.
explorer dist
exit /b 0
:fail
echo.
echo Something went wrong. Read the messages above.
pause
exit /b 1
