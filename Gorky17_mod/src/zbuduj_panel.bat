@echo off
call "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars32.bat" >nul 2>nul
cl /nologo /O2 /LD /MT /W3 g17mod.c /Fe:winmm_panel.dll /link /DEF:winmm.def user32.lib kernel32.lib dbghelp.lib
