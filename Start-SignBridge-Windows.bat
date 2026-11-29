@echo off
rem Double-click this file to start SignBridge on Windows.
cd /d "%~dp0"
title SignBridge
echo SignBridge
echo ----------
where py >nul 2>nul
if not errorlevel 1 goto use_py
where python >nul 2>nul
if not errorlevel 1 goto use_python
echo.
echo SignBridge needs Python 3.10 or newer.
echo Opening the download page: install it, then double-click this file again.
start "" "https://www.python.org/downloads/"
goto done

:use_py
py -3 start.py
goto done

:use_python
python start.py

:done
echo.
pause
