@echo off
REM Abre Gratinata POS con impresion automatica (sin dialogo).
REM La impresora predeterminada de Windows debe ser la XPrinter XP-A160H.
set CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
start "" %CHROME% --kiosk-printing --user-data-dir="%LOCALAPPDATA%\GratinataPOS" --app=https://ariel612.github.io/GRATINATA-POS/
