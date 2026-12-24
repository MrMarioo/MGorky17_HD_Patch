@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul
cd /d %~dp0
cl /nologo /O2 /MT /W1 test.c licznik.cpp /Fe:test.exe /link user32.lib gdi32.lib d3d11.lib
