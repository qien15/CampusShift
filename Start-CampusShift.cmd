@echo off
cd /d "%~dp0"
echo Open http://localhost:8000/ in your browser.
echo Keep this window open while you use CampusShift.
py -m http.server 8000 --bind localhost --directory public
pause
