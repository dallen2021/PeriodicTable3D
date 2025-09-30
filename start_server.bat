@echo off
REM start_server.bat - serve the current directory over HTTP (Windows)

REM Usage: start_server.bat [port]
SETLOCAL

SET "PORT=%~1"
IF "%PORT%"=="" SET "PORT=8000"

REM Change to the directory where this .bat lives
PUSHD "%~dp0"

ECHO Serving directory: %CD%
ECHO Port: %PORT%
ECHO.

REM Try to open the default browser (may open before server is fully ready)
START "" "http://localhost:%PORT%/"

REM Try Python 3, then python, then npx/http-server. If none found, show instructions.
WHERE python3 >NUL 2>NUL
IF %ERRORLEVEL%==0 (
	ECHO Using python3 -m http.server
	python3 -m http.server %PORT% --bind 0.0.0.0
	GOTO :EOF
)

WHERE python >NUL 2>NUL
IF %ERRORLEVEL%==0 (
	ECHO Using python -m http.server
	python -m http.server %PORT% --bind 0.0.0.0
	GOTO :EOF
)

WHERE npx >NUL 2>NUL
IF %ERRORLEVEL%==0 (
	ECHO Using npx http-server
	npx http-server -p %PORT%
	GOTO :EOF
)

WHERE http-server >NUL 2>NUL
IF %ERRORLEVEL%==0 (
	ECHO Using global http-server
	http-server -p %PORT%
	GOTO :EOF
)

ECHO.
ECHO ERROR: No supported HTTP server found.
ECHO Install Python 3 (https://python.org) or Node + http-server (npm i -g http-server).
ECHO Press any key to exit...
PAUSE >NUL

POPD
ENDLOCAL