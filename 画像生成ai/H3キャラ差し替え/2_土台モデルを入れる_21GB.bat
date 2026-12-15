@echo off
setlocal
set "D=%LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Shared\models\diffusion_models"
set "F=minimax_h3_ref2va_pruned_int8_convrot.safetensors"
set "U=https://huggingface.co/Comfy-Org/MiniMax-H3/resolve/main/diffusion_models/%F%"
set /a N=0

echo MiniMax H3 Ref2VA base model (about 21GB). This takes a long time.
echo If the connection drops, it retries automatically and continues.
echo.

:again
set /a N+=1
echo --- try %N% ---
curl.exe -L --fail -C - --retry 5 --retry-delay 10 --retry-all-errors -o "%D%\%F%" "%U%"
if not errorlevel 1 goto ok
if %N% GEQ 30 goto err
echo Connection dropped. Retry in 10 seconds...
timeout /t 10 /nobreak >nul
goto again

:ok
echo.
echo DONE. OK
pause
exit /b 0

:err
echo.
echo FAILED 30 times. Please tell Claude.
pause
exit /b 1
