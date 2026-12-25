@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del t.exe 2>nul
cl /nologo /O2 /MT /W3 /D_CRT_SECURE_NO_WARNINGS t.c /Fe:t.exe /link /BASE:0x10000000 /FIXED kernel32.lib || exit /b 1
