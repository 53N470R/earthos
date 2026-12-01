@echo off
cd /d "%~dp0"
echo EarthOS is starting at http://localhost:8765
python -m http.server 8765 --bind 127.0.0.1
