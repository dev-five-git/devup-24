; Devup24 Windows installer (Inno Setup 6). Built by .github/workflows/release.yml:
;   iscc /DVersion=0.1.0 /DSource=release\devup24-0.1.0-win-x64 /DOutput=release packaging\windows\devup24.iss
; Installs into Program Files\Devup24, puts that folder on PATH (devup24 setup-code etc. from an
; administrator prompt) and registers the devup24 service with "devup24 service install".
; Updating stops the service first and keeps data\; uninstalling removes the service and the
; program but leaves data\ unless the user agrees to delete it.

#ifndef Version
  #define Version "0.0.0"
#endif
#ifndef Source
  #error Pass /DSource=<the release folder from scripts/package.mjs win-x64>
#endif
#ifndef Output
  #define Output "."
#endif

[Setup]
AppId={{6F1B3C2E-9D4A-4E7B-A5C1-D24A0B7E2F31}
AppName=Devup24
AppVersion={#Version}
AppPublisher=DevFive
AppPublisherURL=https://devfive.kr
DefaultDirName={autopf}\Devup24
DisableDirPage=auto
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
ChangesEnvironment=yes
OutputDir={#Output}
OutputBaseFilename=devup24-{#Version}-win-x64-setup
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
UninstallDisplayName=Devup24
UninstallDisplayIcon={app}\devup24.exe

[Languages]
; Korean ships with Inno Setup 6.3 and later; an older compiler falls back to English.
#if FileExists(AddBackslash(CompilerPath) + "Languages\Korean.isl")
Name: "korean"; MessagesFile: "compiler:Languages\Korean.isl"
#else
Name: "english"; MessagesFile: "compiler:Default.isl"
#endif

[Files]
Source: "{#Source}\*"; DestDir: "{app}"; Excludes: "data\*"; Flags: recursesubdirs createallsubdirs ignoreversion

[Run]
Filename: "{app}\devup24.exe"; Parameters: "service install"; Flags: runhidden waituntilterminated; StatusMsg: "devup24 서비스를 등록하는 중…"
Filename: "http://localhost:3000"; Description: "관리 화면 열기"; Flags: postinstall shellexec skipifsilent nowait

[UninstallRun]
Filename: "{app}\devup24.exe"; Parameters: "service uninstall"; Flags: runhidden waituntilterminated; RunOnceId: "devup24-service"

[Code]
const
  EnvKey = 'SYSTEM\CurrentControlSet\Control\Session Manager\Environment';

function OnPath(Dir: string): Boolean;
var
  Paths: string;
begin
  if not RegQueryStringValue(HKLM, EnvKey, 'Path', Paths) then
    Result := False
  else
    Result := Pos(';' + Uppercase(Dir) + ';', ';' + Uppercase(Paths) + ';') > 0;
end;

procedure AddToPath(Dir: string);
var
  Paths: string;
begin
  if OnPath(Dir) then exit;
  if not RegQueryStringValue(HKLM, EnvKey, 'Path', Paths) then Paths := '';
  if (Paths <> '') and (Copy(Paths, Length(Paths), 1) <> ';') then Paths := Paths + ';';
  RegWriteExpandStringValue(HKLM, EnvKey, 'Path', Paths + Dir);
end;

procedure RemoveFromPath(Dir: string);
var
  Paths: string;
  P: Integer;
begin
  if not RegQueryStringValue(HKLM, EnvKey, 'Path', Paths) then exit;
  Paths := ';' + Paths + ';';
  P := Pos(';' + Uppercase(Dir) + ';', Uppercase(Paths));
  if P = 0 then exit;
  Delete(Paths, P, Length(Dir) + 1);
  RegWriteExpandStringValue(HKLM, EnvKey, 'Path', Copy(Paths, 2, Length(Paths) - 2));
end;

// An update replaces devup24.exe and web\: stop the running service first.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Code: Integer;
begin
  Exec(ExpandConstant('{sys}\sc.exe'), 'stop devup24', '', SW_HIDE, ewWaitUntilTerminated, Code);
  Sleep(3000);
  Result := '';
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then AddToPath(ExpandConstant('{app}'));
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    RemoveFromPath(ExpandConstant('{app}'));
    if DirExists(ExpandConstant('{app}\data')) then
      if (not UninstallSilent) and
         (MsgBox('감시 기록과 설정이 든 data 폴더도 지울까요?' + #13#10 +
                 '지우면 되돌릴 수 없습니다. 남겨 두면 다시 설치할 때 그대로 씁니다.',
                 mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES) then
        DelTree(ExpandConstant('{app}\data'), True, True, True);
  end;
end;
