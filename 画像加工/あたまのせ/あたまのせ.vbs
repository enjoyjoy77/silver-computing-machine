' atamanose launcher (ASCII only)
' Drop image files onto this file -> they float on screen as stickers.
' Double-click without files -> float the copied picture (and bring back last time).
Option Explicit
Dim fso, sh, exe, args, i
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
exe = "C:\Users\sirak\atamanose\app\Sticker.exe"
If Not fso.FileExists(exe) Then
    MsgBox "Atamanose no honntai ga mitsukarimasen:" & vbCrLf & exe & vbCrLf & "Claude ni tsutaete kudasai.", 16, "atamanose"
    WScript.Quit
End If
If WScript.Arguments.Count = 0 Then
    args = " --resume --paste"
Else
    args = " --no-matte"
    For i = 0 To WScript.Arguments.Count - 1
        args = args & " """ & WScript.Arguments(i) & """"
    Next
End If
sh.Run """" & exe & """" & args, 1, False
