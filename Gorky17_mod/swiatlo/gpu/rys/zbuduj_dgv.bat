@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del dgv.exe 2>nul
for %%i in (1 2 3 4) do if not exist dgv.exe cl /nologo /O2 /MT /W3 dgv.c /Fe:dgv.exe /link /BASE:0x10000000 /FIXED /DYNAMICBASE:NO
if not exist dgv.exe exit /b 1
