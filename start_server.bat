@echo off
REM start_server.bat — serve the current folder on Windows

SETLOCAL
SET "PORT=%~1"
IF "%PORT%"=="" SET "PORT=8000"

REM cd to script directory
PUSHD "%~dp0" || (echo Failed to cd to script dir & goto :end)

echo Serving: %CD%
echo Port: %PORT%
echo.

REM Quick port check
FOR /F "usebackq skip=4 tokens=1,2" %%A IN (`netstat -ano ^| findstr /R /C:":%PORT% *LISTENING"`) DO (
  echo ERROR: Port %PORT% already in use by PID %%B
  goto :end
)

REM Prefer localhost to avoid firewall prompts
SET "BIND=127.0.0.1"

REM Open browser after short delay without blocking
start "" cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%/"

REM Try py, then python, then python3, then node http-server
where py >nul 2>nul
if %errorlevel%==0 (
  echo Using: py -3 -m http.server
  py -3 -m http.server %PORT% --bind %BIND%
  goto :end
)

where python >nul 2>nul
if %errorlevel%==0 (
  echo Using: python -m http.server
  python -m http.server %PORT% --bind %BIND%
  goto :end
)

where python3 >nul 2>nul
if %errorlevel%==0 (
  echo Using: python3 -m http.server
  python3 -m http.server %PORT% --bind %BIND%
  goto :end
)

where http-server >nul 2>nul
if %errorlevel%==0 (
  echo Using: global http-server
  http-server -p %PORT%
  goto :end
)

where npx >nul 2>nul
if %errorlevel%==0 (
  echo Using: npx http-server
  npx http-server -p %PORT%
  goto :end
)

echo.
echo ERROR: No HTTP server available.
echo Install Python 3 or Node (npm i -g http-server).

:end
POPD
ENDLOCAL
