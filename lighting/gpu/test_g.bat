@echo off
rem Builds test_e\test_g.exe, the whole patch with real models. Needs the DLLs copied by test_e.bat.
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del test_e\test_g.exe 2>nul
cl /nologo /O2 /MT /W3 test_g.c /Fo:test_e\test_g.obj /Fe:test_e\test_g.exe /link /BASE:0x10000000 /DYNAMICBASE:NO /FIXED user32.lib gdi32.lib kernel32.lib dbghelp.lib d3d11.lib dxguid.lib ddraw.lib || exit /b 1
