@echo off
cd /d "%~dp0"
start "" http://localhost:8125/
python serve.py 8125
if errorlevel 1 py serve.py 8125
pause
