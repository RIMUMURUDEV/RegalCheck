@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe python -m venv .venv
if errorlevel 1 goto fail
.venv\Scripts\python.exe -c "import flask, sklearn, openpyxl, reportlab, numpy, dateutil" 2>nul
if errorlevel 1 .venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 goto fail
.venv\Scripts\python.exe app.py
if not errorlevel 1 exit /b
:fail
echo Bitte Python 3.12 und Internetzugang bei Erstinstallation pruefen.
pause
