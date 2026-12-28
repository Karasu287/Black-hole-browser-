; Minimalist Silent Bootstrapper for Black hole Browser Setup
#define MyAppName "Black hole Browser Setup"
#define MyAppVersion "1.16.6.1"
#define MyAppPublisher "Karasu x Gemini"
#define MyAppExeName "Black hole Browser Setup.exe"

[Setup]
AppId={{C7684613-2E1A-4C2E-83F3-A5B2B8FE547A}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={tmp}\BlackHoleSetup
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableFinishedPage=yes
DisableWelcomePage=yes
ShowLanguageDialog=no
OutputDir=output_installer
OutputBaseFilename=Black_Hole_Browser_Setup_v1.16.6.1
SetupIconFile=icon.ico
Compression=lzma2/fast
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
Uninstallable=no

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"

[Files]
; Stage 1: Lightweight installer shell only (extracted first so UI appears immediately)
Source: "dist_installer\Black hole Browser Setup-win32-x64\*"; Excludes: "resources\app_payload\*,locales\*.pak,LICENSES.chromium.html"; DestDir: "{tmp}\BlackHoleSetup"; Flags: ignoreversion recursesubdirs createallsubdirs dontcopy
Source: "dist_installer\Black hole Browser Setup-win32-x64\locales\ru.pak"; DestDir: "{tmp}\BlackHoleSetup\locales"; Flags: ignoreversion dontcopy
Source: "dist_installer\Black hole Browser Setup-win32-x64\locales\en-US.pak"; DestDir: "{tmp}\BlackHoleSetup\locales"; Flags: ignoreversion dontcopy
; Stage 2: Full browser payload (extracted asynchronously while installer UI is already visible)
Source: "dist_installer\Black hole Browser Setup-win32-x64\resources\app_payload\*"; DestDir: "{tmp}\BlackHolePayload"; Flags: ignoreversion recursesubdirs createallsubdirs dontcopy

[Code]
function ShowWindow(hWnd: HWND; nCmdShow: Integer): BOOL;
external 'ShowWindow@user32.dll stdcall';

function SetWindowLong(hWnd: HWND; nIndex: Integer; dwNewLong: Longint): Longint;
external 'SetWindowLongW@user32.dll stdcall';

function GetWindowLong(hWnd: HWND; nIndex: Integer): Longint;
external 'GetWindowLongW@user32.dll stdcall';

function FindWindow(lpClassName, lpWindowName: String): HWND;
external 'FindWindowW@user32.dll stdcall';

const
  GWL_EXSTYLE = -20;
  WS_EX_TOOLWINDOW = $00000080;
  WS_EX_APPWINDOW = $00040000;

procedure HideInnoTaskbarAndWindows();
var
  H: HWND;
begin
  try
    if MainForm <> nil then
    begin
      ShowWindow(MainForm.Handle, SW_HIDE);
      SetWindowLong(MainForm.Handle, GWL_EXSTYLE, (GetWindowLong(MainForm.Handle, GWL_EXSTYLE) or WS_EX_TOOLWINDOW) and not WS_EX_APPWINDOW);
      ShowWindow(MainForm.Handle, SW_HIDE);
    end;
  except
  end;
  try
    H := FindWindow('TApplication', 'Установка');
    if H <> 0 then
    begin
      ShowWindow(H, SW_HIDE);
      SetWindowLong(H, GWL_EXSTYLE, (GetWindowLong(H, GWL_EXSTYLE) or WS_EX_TOOLWINDOW) and not WS_EX_APPWINDOW);
      ShowWindow(H, SW_HIDE);
    end;
    H := FindWindow('TApplication', ExpandConstant('{#MyAppName}'));
    if H <> 0 then
    begin
      ShowWindow(H, SW_HIDE);
      SetWindowLong(H, GWL_EXSTYLE, (GetWindowLong(H, GWL_EXSTYLE) or WS_EX_TOOLWINDOW) and not WS_EX_APPWINDOW);
      ShowWindow(H, SW_HIDE);
    end;
  except
  end;
end;

function InitializeSetup(): Boolean;
var
  ResultCode: Integer;
  PayloadDir: String;
  PendingFile: String;
  ReadyFile: String;
  ExtraArgs: String;
  CurParam: String;
  I: Integer;
  WaitCount: Integer;
  SetupHwnd: HWND;
begin
  // Hide Inno Setup taskbar button and windows immediately
  HideInnoTaskbarAndWindows();

  // Forward supported CLI flags (e.g. --auto-update, --target-dir=..., --uninstall)
  ExtraArgs := '';
  for I := 1 to ParamCount do
  begin
    CurParam := ParamStr(I);
    if (CompareText(CurParam, '--auto-update') = 0) or
       (CompareText(CurParam, '--update') = 0) or
       (CompareText(CurParam, '--uninstall') = 0) then
    begin
      ExtraArgs := ExtraArgs + ' ' + CurParam;
    end
    else if Pos('--target-dir=', Lowercase(CurParam)) = 1 then
    begin
      ExtraArgs := ExtraArgs + ' "' + CurParam + '"';
    end;
  end;

  PayloadDir := ExpandConstant('{tmp}\BlackHolePayload');
  PendingFile := PayloadDir + '\.pending';
  ReadyFile := PayloadDir + '\.ready';

  // 1. Extract lightweight installer shell ONLY and launch UI immediately
  ForceDirectories(PayloadDir);
  SaveStringToFile(PendingFile, '1', False);
  ExtractTemporaryFiles('{tmp}\BlackHoleSetup\*');

  HideInnoTaskbarAndWindows();

  Exec(
    ExpandConstant('{tmp}\BlackHoleSetup\Black hole Browser Setup.exe'),
    '--payload-dir="' + PayloadDir + '" --staged-payload' + ExtraArgs,
    '',
    SW_SHOW,
    ewNoWait,
    ResultCode
  );

  // 2. Extract full browser payload while the Black Hole Setup window is already visible
  ExtractTemporaryFiles('{tmp}\BlackHolePayload\*');
  DeleteFile(PendingFile);
  SaveStringToFile(ReadyFile, '1', False);

  // 3. Keep temp directory alive until the custom installer window closes
  WaitCount := 0;
  SetupHwnd := FindWindow('Chrome_WidgetWin_1', 'Black hole Browser • Установка');
  while (SetupHwnd = 0) and (WaitCount < 30) do
  begin
    Sleep(100);
    WaitCount := WaitCount + 1;
    SetupHwnd := FindWindow('Chrome_WidgetWin_1', 'Black hole Browser • Установка');
  end;

  while SetupHwnd <> 0 do
  begin
    Sleep(200);
    SetupHwnd := FindWindow('Chrome_WidgetWin_1', 'Black hole Browser • Установка');
  end;

  // Allow Electron process to flush and exit cleanly before Inno cleans {tmp}
  Sleep(500);

  // 4. Terminate Inno Setup silently
  Result := False;
end;
