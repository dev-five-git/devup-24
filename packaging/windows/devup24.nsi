; Devup24 Windows installer (NSIS 3, zlib licence). Built by .github/workflows/release.yml:
;   makensis /DVERSION=0.1.0 /DSOURCE=<absolute release folder> /DOUTPUT=<absolute dir> packaging\windows\devup24.nsi
; Installs into Program Files\Devup24, puts that folder on PATH (devup24 setup-code from an
; administrator terminal, cmd or PowerShell) and registers the devup24 service with
; "devup24 service install". Updating stops the service first and keeps data\; uninstalling
; removes the service, PATH entry and program, and asks before deleting data\.

Unicode true
!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!ifndef SOURCE
  !error "Pass /DSOURCE=<absolute path of the scripts/package.mjs win-x64 folder>"
!endif
!ifndef OUTPUT
  !define OUTPUT "."
!endif
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Devup24"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

Name "Devup24"
OutFile "${OUTPUT}\devup24-${VERSION}-win-x64-setup.exe"
InstallDir "$PROGRAMFILES64\Devup24"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
ManifestDPIAware true
BrandingText "Devup24 ${VERSION}"

; The app icon (Figma D4 11:22952, 16~256) on the setup file, the uninstaller and the windows;
; the wizard's head shows it on white (header.bmp, 150×57, made from devup24-48.png).
!define MUI_ICON "devup24.ico"
!define MUI_UNICON "devup24.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_HEADERIMAGE_UNBITMAP "header.bmp"
; The finish page's left panel had NSIS's own picture: white with the 64px icon (side.bmp,
; 164×314).
!define MUI_WELCOMEFINISHPAGE_BITMAP "side.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "side.bmp"

!define MUI_ABORTWARNING
; NSIS's Korean texts write the name with both particles, '(을)를'. The name is fixed, so the
; pages shown here say it plainly (검수 03:26).
!define MUI_PAGE_HEADER_SUBTEXT "Devup24를 설치할 폴더를 골라 주세요."
!define MUI_DIRECTORYPAGE_TEXT_TOP "Devup24를 아래 폴더에 설치합니다. 다른 폴더에 설치하려면 [찾아보기]를 누르세요."
!insertmacro MUI_PAGE_DIRECTORY
!define MUI_PAGE_HEADER_TEXT "설치 중"
!define MUI_PAGE_HEADER_SUBTEXT "Devup24를 설치하는 동안 잠시 기다려 주세요."
!insertmacro MUI_PAGE_INSTFILES
; Button names in brackets, as on the folder page.
!define MUI_FINISHPAGE_TEXT "Devup24를 설치했습니다.$\r$\n$\r$\n설치 프로그램을 마치려면 [마침]을 누르세요."
!define MUI_FINISHPAGE_LINK "관리 화면 열기 (http://localhost:3000)"
!define MUI_FINISHPAGE_LINK_LOCATION "http://localhost:3000"
!insertmacro MUI_PAGE_FINISH
; Under the title 'Devup24 제거', not the same words again (검수 04:26).
!define MUI_PAGE_HEADER_SUBTEXT "제거할 위치를 확인해 주세요."
!define MUI_UNCONFIRMPAGE_TEXT_TOP "Devup24를 아래 폴더에서 제거합니다. 계속하려면 [제거]를 누르세요."
!insertmacro MUI_UNPAGE_CONFIRM
!define MUI_PAGE_HEADER_TEXT "제거 중"
!define MUI_PAGE_HEADER_SUBTEXT "Devup24를 제거하는 동안 잠시 기다려 주세요."
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Korean"
; The rest of NSIS's own Korean with its spacing put right (검수 03:29): the title bar while
; installing, the details list and the file error box.
LangString ^InstallingSubCaption ${LANG_KOREAN} ": 파일 설치 중"
LangString ^UninstallingSubCaption ${LANG_KOREAN} ": 제거 중"
LangString ^Registering ${LANG_KOREAN} "등록 중: "
LangString ^Unregistering ${LANG_KOREAN} "등록 해제 중: "
LangString ^DeleteOnReboot ${LANG_KOREAN} "재부팅 시 삭제: "
LangString ^RenameOnReboot ${LANG_KOREAN} "재부팅 시 이름 변경: "
LangString ^ErrorDecompressing ${LANG_KOREAN} "압축 해제 중 오류가 났습니다. 설치 파일이 손상되었습니다."
LangString ^InvalidOpcode ${LANG_KOREAN} "설치 파일 손상: 잘못된 실행 코드"
LangString ^FileError ${LANG_KOREAN} "다음 파일을 열 수 없습니다:$\r$\n$\t$\"$0$\"$\r$\n[중단]을 눌러 설치를 끝내거나, [다시 시도]를 눌러 다시 시도하거나, [무시]를 눌러 이 파일을 건너뛰세요."
LangString ^FileError_NoIgnore ${LANG_KOREAN} "다음 파일을 열 수 없습니다:$\r$\n$\t$\"$0$\"$\r$\n[다시 시도]를 눌러 다시 시도하거나, [취소]를 눌러 설치를 끝내세요."

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "64비트 Windows에서만 설치할 수 있습니다." /SD IDOK
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Function un.onInit
  SetRegView 64
FunctionEnd

; PATH through PowerShell (path.ps1): it keeps the value's REG_EXPAND_SZ type and has no length
; limit, unlike NSIS strings.
!macro EditPath ACTION
  nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTDIR\path.ps1" ${ACTION} "$INSTDIR"'
  Pop $0
!macroend

Section "Devup24"
  SetOutPath "$INSTDIR"
  ; An update replaces devup24.exe and web\: stop the running service first.
  nsExec::Exec '"$SYSDIR\sc.exe" stop devup24'
  Pop $0
  Sleep 3000
  File /r /x data "${SOURCE}\*.*"
  File "path.ps1"
  WriteUninstaller "$INSTDIR\uninstall.exe"

  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayName" "Devup24"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "Publisher" "DevFive"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\devup24.exe"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\uninstall.exe"'
  WriteRegStr HKLM "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\uninstall.exe" /S'
  WriteRegDWORD HKLM "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTALL_KEY}" "NoRepair" 1

  !insertmacro EditPath add

  DetailPrint "Devup24 서비스를 등록하는 중…"
  nsExec::ExecToLog '"$INSTDIR\devup24.exe" service install'
  Pop $0
  ${If} $0 != 0
    MessageBox MB_ICONEXCLAMATION "Devup24 서비스를 등록하지 못했습니다. (오류 코드 $0)$\r$\n프로그램 파일은 설치됐습니다. 관리자 권한 명령 프롬프트에서 devup24 service install을 실행하면 다시 등록합니다." /SD IDOK
    SetErrorLevel 2
  ${EndIf}
SectionEnd

Section "Uninstall"
  nsExec::ExecToLog '"$INSTDIR\devup24.exe" service uninstall'
  Pop $0
  !insertmacro EditPath remove
  RMDir /r "$INSTDIR\web"
  Delete "$INSTDIR\devup24.exe"
  Delete "$INSTDIR\README.txt"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\path.ps1"
  Delete "$INSTDIR\uninstall.exe"
  DeleteRegKey HKLM "${UNINSTALL_KEY}"
  ${If} ${FileExists} "$INSTDIR\data\*.*"
    MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONQUESTION "감시 기록과 설정이 들어 있는 data 폴더도 지울까요?$\r$\n위치: $INSTDIR\data$\r$\n지우면 되돌릴 수 없습니다.$\r$\n남겨 두면 다시 설치할 때 그대로 씁니다." /SD IDNO IDNO keep
    RMDir /r "$INSTDIR\data"
    keep:
  ${EndIf}
  RMDir "$INSTDIR"
SectionEnd
