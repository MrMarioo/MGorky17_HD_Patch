@echo off
rem Builds test_e\test_e.exe (patch compiled in), test_e_dll.exe (loads the finished DLL) and test_e_skin.exe.
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
if not exist test_e mkdir test_e
del test_e\*.exe test_e\*.obj 2>nul
copy /y ..\..\src\test_resztki\DDraw.dll test_e >nul & copy /y ..\..\src\test_resztki\D3DImm.dll test_e >nul & copy /y ..\..\src\test_resztki\dgVoodoo.conf test_e >nul
set L=/link /BASE:0x10000000 /DYNAMICBASE:NO /FIXED user32.lib gdi32.lib kernel32.lib dbghelp.lib d3d11.lib dxguid.lib ddraw.lib
call "%~dp0gdev_shaders.bat" || exit /b 1
cl /nologo /O2 /MT /W3 test_e.c /Fo:test_e\test_e.obj /Fe:test_e\test_e.exe %L% || exit /b 1
cl /nologo /O2 /MT /W3 /DDLLKA test_e.c /Fo:test_e\test_e_dll.obj /Fe:test_e\test_e_dll.exe %L% || exit /b 1
if exist test_e_skin.c cl /nologo /O2 /MT /W3 test_e_skin.c /Fo:test_e\test_e_skin.obj /Fe:test_e\test_e_skin.exe %L% || exit /b 1
