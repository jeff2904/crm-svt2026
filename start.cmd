@echo off
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo.
  echo No se encontro npm. Instala Node.js desde https://nodejs.org y vuelve a intentar.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo.
  echo Instalando dependencias por primera vez...
  echo.
  call npm install
  if errorlevel 1 goto error
)

echo.
echo ============================================
echo   SERVITEC R^&J - iniciando aplicacion
echo   Abre: http://localhost:5173
echo   Para detener: Ctrl + C
echo ============================================
echo.
call npm run dev
goto end

:error
echo.
echo Ocurrio un error al instalar las dependencias.
echo Revisa tu conexion a internet y vuelve a ejecutar este archivo.
echo.
pause

:end
endlocal
