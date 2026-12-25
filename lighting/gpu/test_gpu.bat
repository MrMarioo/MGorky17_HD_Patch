@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del test_gpu\test_gpu.exe test_gpu\regresja.exe test_gpu\test_gpu_game.exe 2>nul
call "%~dp0gdev_shaders.bat" || exit /b 1
if not exist test_gpu mkdir test_gpu
copy /y ..\..\src\test_resztki\DDraw.dll test_gpu >nul & copy /y ..\..\src\test_resztki\D3DImm.dll test_gpu >nul & copy /y ..\..\src\test_resztki\dgVoodoo.conf test_gpu >nul
cl /nologo /O2 /MT /W3 test_gpu.c /Fo:test_gpu\ /Fe:test_gpu\test_gpu.exe /link user32.lib gdi32.lib d3d11.lib || exit /b 1
cl /nologo /O2 /MT /W3 test_gpu_game.c /Fo:test_gpu\ /Fe:test_gpu\test_gpu_game.exe /link /BASE:0x10000000 /DYNAMICBASE:NO /FIXED user32.lib gdi32.lib kernel32.lib dbghelp.lib d3d11.lib || exit /b 1
cl /nologo /O2 /W3 /D _CRT_SECURE_NO_WARNINGS test.c /Fo:test_gpu\regresja.obj /Fe:test_gpu\regresja.exe || exit /b 1
