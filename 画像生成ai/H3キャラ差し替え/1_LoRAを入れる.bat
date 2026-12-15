@echo off
setlocal
set "D=%LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Shared\models\loras"
set "HF=https://huggingface.co/akatz-ai/MiniMax-H3-Character-Swap-LoRA/resolve/main"

echo [1/2] Character swap LoRA v1.5 (about 150MB) ...
curl.exe -L --fail -C - -o "%D%\h3_character_swap_v1.5.safetensors" "%HF%/h3_character_swap_v1.5.safetensors"
if errorlevel 1 goto err

echo [2/2] Workflow file ...
curl.exe -L --fail -o "%~dp0H3_Character_Swap_v1_Ref2VA.json" "%HF%/examples/H3%%20Character%%20Swap%%20v1%%20Ref2VA.json"
if errorlevel 1 goto err

echo.
echo DONE. OK
pause
exit /b 0

:err
echo.
echo FAILED. Please tell Claude.
pause
exit /b 1
