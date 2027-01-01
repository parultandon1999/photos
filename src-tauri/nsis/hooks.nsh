; Custom NSIS hooks to integrate "Open in Photos" right-click context menu
; and Default Apps registration for Windows Explorer.

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos" "" "Open in Photos"
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos" "Icon" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr HKCU "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "Photos"
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"

  WriteRegStr HKCU "Software\Photos\Capabilities" "ApplicationName" "Photos"
  WriteRegStr HKCU "Software\Photos\Capabilities" "ApplicationDescription" "Fast, minimal desktop photo viewer and image library manager"
  WriteRegStr HKCU "Software\RegisteredApplications" "Photos" "Software\Photos\Capabilities"
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\image\shell\OpenInPhotos"
  DeleteRegKey HKCU "Software\Classes\Applications\${MAINBINARYNAME}.exe"
  DeleteRegKey HKCU "Software\Photos"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Photos"
!macroend
