@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
cl /nologo /O2 siatka.c /link /out:siatka.exe >nul
