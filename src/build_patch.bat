@echo off
rem winmm_rys.dll for the Polish gorky17.exe and winmm_VERSION.dll for every build described in versions
call "%~dp0..\tools\vcvars.bat" x86 || exit /b 1
cd /d %~dp0
del winmm_rys.dll 2>nul
call "%~dp0..\lighting\gpu\gdev_shaders.bat" || exit /b 1
call "%~dp0d6_shaders.bat" || exit /b 1
cd /d %~dp0
call :compile rys || exit /b 1
for %%v in (versions\*_map.txt versions\gog_*.txt) do call :version %%~nv || exit /b 1
exit /b 0

:version
set v=%1
set v=%v:_map=%
del winmm_%v%.dll 2>nul
node ..\tools\translate_addresses.js %v% rys_obj\%v%_source || exit /b 1
pushd rys_obj\%v%_source\src
call :compile %v%
popd
if not exist rys_obj\%v%_source\src\winmm_%v%.dll exit /b 1
move /y rys_obj\%v%_source\src\winmm_%v%.dll winmm_%v%.dll >nul
exit /b 0

:compile
if not exist rys_obj mkdir rys_obj
cl /nologo /O2 /LD /MT /W3 g17mod.c /Fo:rys_obj\ /Fe:winmm_%1.dll /link /DEF:winmm.def /IMPLIB:rys_obj\winmm_%1.lib user32.lib kernel32.lib dbghelp.lib d3d11.lib || exit /b 1
if not exist winmm_%1.dll exit /b 1
exit /b 0
