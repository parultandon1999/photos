; Photos — Custom 64-bit Windows Installer UI & OS Integration
; Matches the app's warm editorial palette (#FAF9F6 surface, #F5F4F1 canvas, #171715 charcoal ink).

; --- Visual Styling (MUI2) ---
!define MUI_BGCOLOR "FFFFFF"
!define MUI_TEXTCOLOR "111318"

!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADER_TRANSPARENT_TEXT
!define MUI_HEADERIMAGE_BITMAP_STRETCH AspectFitHeight
!define MUI_WELCOMEFINISHPAGE_BITMAP_STRETCH FitControl

!define MUI_INSTFILESPAGE_COLORS "111318 F3F5F8"
!define MUI_INSTFILESPAGE_PROGRESSBAR "smooth"

!define MUI_ABORTWARNING
!define MUI_ABORTWARNING_TEXT "Cancel Photos 64-bit setup? Any changes made so far may be incomplete."
!define MUI_UNABORTWARNING

; --- Welcome Page Copy ---
!define MUI_WELCOMEPAGE_TITLE "Install Photos (64-bit)"
!define MUI_WELCOMEPAGE_TITLE_3LINES
!define MUI_WELCOMEPAGE_TEXT "A fast, minimal 64-bit photo viewer, library manager, and offline editing studio for Windows.$\r$\n$\r$\n  •  Native 64-bit engine with HEIC, AVIF, RAW, JXL & video playback$\r$\n  •  Non-destructive studio editing & optional local AI background removal$\r$\n  •  Install for all users or just for your Windows account$\r$\n$\r$\nClick Next to choose your installation options."

; --- Directory & Scope Copy ---
!define MULTIUSER_INSTALLMODEPAGE_TEXT_TOP "Choose whether to install Photos (64-bit) for all users or only for your Windows account."
!define MULTIUSER_INSTALLMODEPAGE_TEXT_ALLUSERS "Install for anyone using this computer"
!define MULTIUSER_INSTALLMODEPAGE_TEXT_CURRENTUSER "Install just for me"
!define MUI_DIRECTORYPAGE_TEXT_TOP "Setup will install Photos (64-bit) and its modular runtime into the following folder. Click Next to continue or Browse to choose another location."

; --- Finish Page ---
!macro NSIS_HOOK_PREFINISHPAGE
  !ifdef MUI_FINISHPAGE_TITLE
    !undef MUI_FINISHPAGE_TITLE
  !endif
  !define MUI_FINISHPAGE_TITLE "Photos is ready"
  !ifdef MUI_FINISHPAGE_TEXT
    !undef MUI_FINISHPAGE_TEXT
  !endif
  !define MUI_FINISHPAGE_TEXT "Photos (64-bit) has been installed successfully with a Desktop shortcut.$\r$\n$\r$\nRight-click any image and choose Open in Photos, or set Photos as your default viewer in Windows Settings → Default apps."
  !ifdef MUI_FINISHPAGE_RUN_TEXT
    !undef MUI_FINISHPAGE_RUN_TEXT
  !endif
  !define MUI_FINISHPAGE_RUN_TEXT "Launch Photos now"
  !ifdef MUI_FINISHPAGE_SHOWREADME
    !undef MUI_FINISHPAGE_SHOWREADME
  !endif
!macroend

; --- 64-bit Guard ---
!macro NSIS_HOOK_PREINSTALL
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP|MB_OK "Photos requires a 64-bit edition of Windows 10 or Windows 11."
    Abort
  ${EndIf}
!macroend

; --- Native 64-bit OS Integration ("Open in Photos" + Default Apps + Clean File Icons) ---
!macro NSIS_HOOK_POSTINSTALL
  SetRegView 64
  ${If} $MultiUser.InstallMode == "AllUsers"
    WriteRegStr HKLM "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos" "" "Open in Photos"
    WriteRegStr HKLM "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos" "Icon" "$INSTDIR\assets\icon.ico,0"
    WriteRegStr HKLM "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

    WriteRegStr HKLM "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "Photos"
    WriteRegStr HKLM "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
    WriteRegStr HKLM "Software\Classes\Applications\${MAINBINARYNAME}.exe\DefaultIcon" "" "$INSTDIR\assets\file-image.ico,0"

    WriteRegStr HKLM "Software\Classes\Photos.Image\DefaultIcon" "" "$INSTDIR\assets\file-image.ico,0"
    WriteRegStr HKLM "Software\Classes\Photos.Video\DefaultIcon" "" "$INSTDIR\assets\file-video.ico,0"

    WriteRegStr HKLM "Software\Photos\Capabilities" "ApplicationName" "Photos"
    WriteRegStr HKLM "Software\Photos\Capabilities" "ApplicationDescription" "Fast, minimal 64-bit desktop photo viewer and offline editing studio"
    WriteRegStr HKLM "Software\RegisteredApplications" "Photos" "Software\Photos\Capabilities"
  ${Else}
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos" "" "Open in Photos"
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos" "Icon" "$INSTDIR\assets\icon.ico,0"
    WriteRegStr HKCU "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

    WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "Photos"
    WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
    WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\DefaultIcon" "" "$INSTDIR\assets\file-image.ico,0"

    WriteRegStr HKCU "Software\Classes\Photos.Image\DefaultIcon" "" "$INSTDIR\assets\file-image.ico,0"
    WriteRegStr HKCU "Software\Classes\Photos.Video\DefaultIcon" "" "$INSTDIR\assets\file-video.ico,0"

    WriteRegStr HKCU "Software\Photos\Capabilities" "ApplicationName" "Photos"
    WriteRegStr HKCU "Software\Photos\Capabilities" "ApplicationDescription" "Fast, minimal 64-bit desktop photo viewer and offline editing studio"
    WriteRegStr HKCU "Software\RegisteredApplications" "Photos" "Software\Photos\Capabilities"
  ${EndIf}
  ; Also update HKCU overrides if user previously registered inside the app
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\DefaultIcon" "" "$INSTDIR\assets\file-image.ico,0"
  WriteRegStr HKCU "Software\Classes\Photos.Image\DefaultIcon" "" "$INSTDIR\assets\file-image.ico,0"
  WriteRegStr HKCU "Software\Classes\Photos.Video\DefaultIcon" "" "$INSTDIR\assets\file-video.ico,0"
  SetRegView lastused

  ${If} $MultiUser.InstallMode == "AllUsers"
    SetShellVarContext all
  ${Else}
    SetShellVarContext current
  ${EndIf}

  ; Explicitly write Start Menu shortcut with the real app icon
  CreateDirectory "$SMPROGRAMS\${PRODUCTNAME}"
  Delete "$SMPROGRAMS\${PRODUCTNAME}\${PRODUCTNAME}.lnk"
  CreateShortCut "$SMPROGRAMS\${PRODUCTNAME}\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\assets\icon.ico" 0

  ; Always create a crisp Desktop shortcut with the real app icon unless /NS was passed
  ${If} $NoShortcutMode != 1
    Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    CreateShortCut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe" "" "$INSTDIR\assets\icon.ico" 0
  ${EndIf}

  ; Flush Windows Explorer & Start Menu icon cache immediately after install
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ExecWait '"$SYSDIR\ie4uinit.exe" -show'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  SetRegView 64
  DeleteRegKey HKLM "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos"
  DeleteRegKey HKLM "Software\Classes\Applications\${MAINBINARYNAME}.exe"
  DeleteRegKey HKLM "Software\Classes\Photos.Image"
  DeleteRegKey HKLM "Software\Classes\Photos.Video"
  DeleteRegKey HKLM "Software\Photos"
  DeleteRegValue HKLM "Software\RegisteredApplications" "Photos"

  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos"
  DeleteRegKey HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe"
  DeleteRegKey HKCU "Software\Classes\Photos.Image"
  DeleteRegKey HKCU "Software\Classes\Photos.Video"
  DeleteRegKey HKCU "Software\Photos"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Photos"
  SetRegView lastused

  SetShellVarContext all
  Delete "$DESKTOP\${PRODUCTNAME}.lnk"
  SetShellVarContext current
  Delete "$DESKTOP\${PRODUCTNAME}.lnk"
!macroend
