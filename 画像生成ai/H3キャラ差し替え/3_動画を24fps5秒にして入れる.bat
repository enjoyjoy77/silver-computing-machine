@echo off
setlocal
set "IN=%LOCALAPPDATA%\Comfy-Desktop\ComfyUI-Shared\input"
set "FF=%USERPROFILE%\ffmpeg\ffmpeg.exe"
set "SRC=%~1"

if not "%SRC%"=="" goto have
rem No file dropped: use the newest mixkit*.mp4 in Downloads
for /f "delims=" %%F in ('dir /b /o-d "%USERPROFILE%\Downloads\mixkit*.mp4" 2^>nul') do (
  set "SRC=%USERPROFILE%\Downloads\%%F"
  goto have
)
echo No video found.
echo Drag a video file onto this bat, or download the Mixkit video first.
goto err

:have
echo Video: %SRC%
echo Making 24fps, 124 frames (about 5 sec), longest side 864 ...
"%FF%" -y -i "%SRC%" -vf "fps=24,scale=864:864:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2" -frames:v 124 -an -c:v libx264 -pix_fmt yuv420p "%IN%\source_video.mp4"
if errorlevel 1 goto err

echo.
echo DONE. OK
echo In ComfyUI, press R key (refresh) and pick source_video.mp4 in "Source clip".
pause
exit /b 0

:err
echo.
echo FAILED. Please tell Claude.
pause
exit /b 1
