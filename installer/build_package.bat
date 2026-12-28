@echo off
rem build_package.bat: out\package.bin from the models, textures and lighting on this computer, the tracked lists package.txt
rem and versions.txt, the folder extras, and out\Gorky17_HD_Models.zip
setlocal
cd /d %~dp0
if not exist out mkdir out
call ..\tools\vcvars.bat x64 || exit /b 1
cl /nologo /O2 /MT /W3 compress.c /Fo:out\ /Fe:out\compress.exe >nul || exit /b 1
node package.js || exit /b 1
out\compress.exe out\pieces.txt out\index.txt out\package.bin || exit /b 1
node models.js || exit /b 1
node package.js list || exit /b 1
node languages.js
