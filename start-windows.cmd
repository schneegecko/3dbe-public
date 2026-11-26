@echo off
rem Normalstart unter Windows. Seite: http://localhost:5811
rem Bezahltes Senden ist bei jedem Start AUS. Eingeschaltet wird es im Editor (Seite "Check it and send", Schalter "Paid sending").
rem Jede Sendung zeigt vorher Anbieter, Preis und Quelle und braucht eine Bestaetigung.
rem Schluessel liegen verschluesselt unter %USERPROFILE%\.config\street-pov (nie im Projektordner).
rem Dieses Fenster ist der Server: offen lassen, solange der Editor gebraucht wird. Die Seite oeffnet sich von selbst im Browser.
cd /d "%~dp0"
set KEY_STORE=file

rem Laeuft der Editor schon? Dann nur die Seite oeffnen, keinen zweiten Server starten.
powershell -NoProfile -Command "try { (New-Object Net.Sockets.TcpClient('127.0.0.1', 5811)).Close(); exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  echo Der Editor laeuft schon. Die Seite wird geoeffnet: http://localhost:5811/
  start "" "http://localhost:5811/"
  timeout /t 3 /nobreak >nul
  exit /b 0
)

rem Seite zwei Sekunden nach dem Serverstart oeffnen.
start "" /min cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:5811/"
node serve.mjs
echo.
echo Der Server ist beendet. Steht oben ein Fehler, bitte an Claude weitergeben.
pause
