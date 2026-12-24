@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cl /nologo /O2 /MT t.c /Fe:t.exe /link /BASE:0x400000 /FIXED /DYNAMICBASE:NO /NXCOMPAT:NO
