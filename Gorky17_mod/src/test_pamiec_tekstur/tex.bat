@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del tex.exe 2>nul
cl /nologo /O2 /MT /W3 tex.c /Fe:tex.exe /link kernel32.lib || exit /b 1
