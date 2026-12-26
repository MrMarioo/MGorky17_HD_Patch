@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cd /d %~dp0
del winmm_trace.dll 2>nul
if not exist trace_obj mkdir trace_obj
cl /nologo /O2 /LD /MT /W3 /DDD_TRACE g17mod.c /Fo:trace_obj\ /Fe:winmm_trace.dll /link /DEF:winmm.def /IMPLIB:trace_obj\winmm_trace.lib user32.lib kernel32.lib dbghelp.lib d3d11.lib dxguid.lib || exit /b 1
