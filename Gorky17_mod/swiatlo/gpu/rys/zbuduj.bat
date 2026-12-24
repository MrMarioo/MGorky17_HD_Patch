@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del test.exe 2>nul
rem cl sometimes stops with C1001 on code it compiles a moment later.
for %%i in (1 2 3 4) do if not exist test.exe cl /nologo /O2 /MT /W3 test.c /Fe:test.exe /link /BASE:0x10000000 /FIXED /DYNAMICBASE:NO
if not exist test.exe exit /b 1
