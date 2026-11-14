; The Serpent's Oath - Windows setup for the LAUNCHER (NSIS 3, Modern UI 2). Built by build-launcher-win.sh, which
; passes (all /D defines):
;   VERSION     x.y.z.w of the launcher           STAGE      the staged launcher folder (the same one the ZIP holds)
;   OUTFILE     the Setup.exe to write            UNINSTLIST generated list of every installed file and folder
;   ICON        the launcher icon (.ico)          WELCOMEBMP / HEADERBMP  optional Modern UI bitmaps
;
; What it does:
;   - Roy 10.11: no wizard at all, a splash instead: the logotype floating on the desktop (see-through window, per-pixel
;     alpha) with a gold loading bar and a small English status line ("Installing... NN%", then "Ready! Opening the
;     launcher..."); no frame, no buttons. It is the SplashWin plugin (plugins/amd64-unicode/SplashWin.dll, source and
;     build in splash/): shown from .onGUIInit, it hides the setup's own window (which still runs the install page and
;     owns any question box) and follows that page's progress bar; it closes when the setup does;
;   - per-user install, no administrator rights: %LOCALAPPDATA%\Programs\The Serpent's Oath Launcher
;     (NOT the game's default folder "%LOCALAPPDATA%\Programs\The Serpent's Oath": the launcher installs the game
;     there itself, and a launcher sitting in that folder would push the game into a nested subfolder);
;   - Start-menu and desktop shortcuts, an "Apps & features" entry (HKCU), "Launch now" on the last page;
;   - running it again over an older install upgrades the launcher in place. The game files (wherever the player
;     installed them) and the saves (%APPDATA%\SerpentsOath) are never touched by install or upgrade;
;   - silent mode for the launcher's own self-update (launcher 1.4.0+, lib/selfupdate.js):
;       SerpentsOath-Setup.exe /S /RELAUNCH /D=<the running launcher's folder>
;     no pages and no questions; it waits (up to 2 minutes) for the launcher that started it to quit and free its exe,
;     upgrades in place, refreshes only the shortcuts the player still has (none are added back), and with /RELAUNCH
;     starts the new launcher when it is done. Still per-user (RequestExecutionLevel user, HKCU): no UAC prompt;
;     launcher 1.7.6 (Roy 13.11: the self-update closed the launcher and nothing came back): with /RELAUNCH it
;       - shows the splash on its own ("Updating... NN%", SplashWin standalone), from the first moment (also while it
;         waits for the old launcher to quit), so the player sees the update;
;       - ALWAYS starts a launcher at the end: the new one when the update worked, the old one when it did not (the
;         launcher did not quit, or files could not be written);
;       - writes what happened to %APPDATA%\SerpentsOath\launcher\update\setup-update.log and its result (ok | busy |
;         failed) to update\self-update-result.txt, which the next launcher reads (main.js selfUpdateOutcome);
;       - the launcher also runs a watch script beside it (lib/selfupdate.js setupWatchScript) that starts the launcher
;         if this setup dies without doing so;
;   - uninstall removes exactly the launcher files this setup put there. Game files and saves are removed only if the
;     player ticks the extra box on the uninstaller's components page (off by default, and off in a silent uninstall).

Unicode true
Target amd64-unicode
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64

!define APPNAME "The Serpent's Oath"
!define EXE "The Serpent's Oath.exe"
!define DIRNAME "The Serpent's Oath Launcher"
!define APPKEY "Software\SerpentsOath\Launcher"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SerpentsOathLauncher"
; the game folder layout the launcher writes (launcher/app/lib/install.js) and its default location (lib/paths.js)
!define MARKER ".serpents-oath-install.json"
!define GAMEDEFAULT "$LOCALAPPDATA\Programs\The Serpent's Oath"
; the launcher's per-user data: saves (localStorage), settings and launcher/state.json (app.setPath in main.js)
!define USERDATA "$APPDATA\SerpentsOath"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\${DIRNAME}"
InstallDirRegKey HKCU "${APPKEY}" "InstallDir"
BrandingText "${APPNAME} ${VERSION}"
ShowInstDetails nevershow
ShowUninstDetails nevershow
AutoCloseWindow true

!include MUI2.nsh
!include LogicLib.nsh
!include FileFunc.nsh
; the splash plugin (prebuilt and committed: a release build needs no compiler; rebuild with splash/build-plugin.sh)
; (relative to this file: makensis works from the script's folder)
!addplugindir /amd64-unicode "plugins/amd64-unicode"

; ---- look ----
!define MUI_ICON "${ICON}"
!define MUI_UNICON "${ICON}"
!ifdef WELCOMEBMP
  !define MUI_WELCOMEFINISHPAGE_BITMAP "${WELCOMEBMP}"
  !define MUI_UNWELCOMEFINISHPAGE_BITMAP "${WELCOMEBMP}"
!endif
!ifdef HEADERBMP
  !define MUI_HEADERIMAGE
  !define MUI_HEADERIMAGE_RIGHT
  !define MUI_HEADERIMAGE_BITMAP "${HEADERBMP}"
  !define MUI_HEADERIMAGE_UNBITMAP "${HEADERBMP}"
!endif
!define MUI_ABORTWARNING
!define MUI_COMPONENTSPAGE_NODESC

; the language dialog (Hebrew / English) preselects the Windows language and remembers the choice
!define MUI_LANGDLL_REGISTRY_ROOT HKCU
!define MUI_LANGDLL_REGISTRY_KEY "${APPKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "InstallerLanguage"
!define MUI_LANGDLL_ALLLANGUAGES

; ---- installer pages: welcome -> install -> finish (with "Launch now", ticked) ----
!define MUI_WELCOMEPAGE_TEXT "$(WelcomeText)"
; Roy 1.11: no wizard. One window with the logo and a progress bar; when the files are in, it closes and the launcher opens.
!define MUI_INSTFILESPAGE_PROGRESSBAR "smooth"
; Roy 10.11: and that window is now the splash (SplashWin); the install page still runs, hidden, under it
!define MUI_CUSTOMFUNCTION_GUIINIT SplashGUIInit
!insertmacro MUI_PAGE_INSTFILES

; ---- uninstaller pages: confirm -> components (the optional "also delete game files and saves" box) -> uninstall ----
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES

; ---- languages (first = default) ----
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Hebrew"

LangString WelcomeText ${LANG_ENGLISH} "This installs the ${APPNAME} launcher on this computer. No administrator rights are needed.$\r$\n$\r$\nOnly the launcher is installed now. To get the game, open the launcher and press DOWNLOAD; it then keeps the game up to date and starts it.$\r$\n$\r$\nIf an older launcher is installed, it is updated. Your installed game and your saved games are kept."
LangString WelcomeText ${LANG_HEBREW} "ההתקנה תתקין במחשב את המשגר של ${APPNAME}. אין צורך בהרשאות מנהל.$\r$\n$\r$\nעכשיו מותקן רק המשגר. כדי לקבל את המשחק, פותחים את המשגר ולוחצים על הורדה; מאז הוא מעדכן את המשחק ומפעיל אותו.$\r$\n$\r$\nאם כבר מותקן משגר ישן יותר, הוא יעודכן. המשחק המותקן והמשחקים השמורים נשארים במקומם."
LangString LaunchNow ${LANG_ENGLISH} "Open ${APPNAME} now"
LangString LaunchNow ${LANG_HEBREW} "לפתוח את ${APPNAME} עכשיו"
LangString StillRunning ${LANG_ENGLISH} "${APPNAME} is still open. Close the launcher and the game, then click Retry."
LangString StillRunning ${LANG_HEBREW} "${APPNAME} עדיין פתוח. נא לסגור את המשגר ואת המשחק ואז ללחוץ על 'נסה שוב'."
LangString UnMain ${LANG_ENGLISH} "The launcher"
LangString UnMain ${LANG_HEBREW} "המשגר"
LangString UnData ${LANG_ENGLISH} "Also delete the downloaded game files and all saved games"
LangString UnData ${LANG_HEBREW} "למחוק גם את קבצי המשחק שהורדו ואת כל המשחקים השמורים"
LangString UnDataSure ${LANG_ENGLISH} "This permanently deletes the game files and ALL your saved games and settings. Delete them?"
LangString UnDataSure ${LANG_HEBREW} "פעולה זו תמחק לצמיתות את קבצי המשחק ואת כל המשחקים השמורים וההגדרות. למחוק?"

; ---- file properties of the Setup.exe ----
VIProductVersion "${VERSION}"
VIFileVersion "${VERSION}"
VIAddVersionKey /LANG=${LANG_ENGLISH} "ProductName" "${APPNAME}"
VIAddVersionKey /LANG=${LANG_ENGLISH} "FileDescription" "${APPNAME} launcher setup"
VIAddVersionKey /LANG=${LANG_ENGLISH} "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_ENGLISH} "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_ENGLISH} "LegalCopyright" ""

; ---- helpers ----
; The launcher (and the game window, which runs inside the launcher's process) must be closed before its files are
; replaced or removed. A running .exe cannot be opened for writing on Windows, so that is the test.
Var WaitTries
Var Upgrade
; /S /RELAUNCH: the launcher's own self-update (1 = yes), and its log file handle
Var SelfUpd
Var SuLog
Var SuRes

; the self-update's folder in the launcher's state folder (launcher/app/lib/selfupdate.js UPDATE_DIR, SETUP_LOG, RESULT)
!define SUDIR "${USERDATA}\launcher\update"
; one line "<local time> <text>" in setup-update.log (UTF-16LE, the setup's own encoding: any folder name survives)
!macro SULOG TEXT
  ${If} $SelfUpd == 1
    Push `${TEXT}`
    Call SuLogLine
  ${EndIf}
!macroend
!define SULOG "!insertmacro SULOG"
!macro WAIT_CLOSED UN
Function ${UN}WaitClosed
  retry:
    ${IfNot} ${FileExists} "$INSTDIR\${EXE}"
      Return
    ${EndIf}
    ClearErrors
    FileOpen $0 "$INSTDIR\${EXE}" a
    ${IfNot} ${Errors}
      FileClose $0
      Return
    ${EndIf}
    ; silent (the launcher's self-update): the launcher quits right after starting this setup, and its helper
    ; processes a moment later. Wait for that (0.5 s steps, 2 minutes) instead of asking; then give up unchanged.
    ; (1.7.6) giving up still leaves a launcher: the old one, untouched, is started (it is most likely still open, and
    ; then simply comes forward), and the result says 'busy'
    ${If} ${Silent}
      IntOp $WaitTries $WaitTries + 1
      ${If} $WaitTries < 240
        Sleep 500
        Goto retry
      ${EndIf}
      !if "${UN}" == ""
        ${If} $SelfUpd == 1
          ${SULOG} "the launcher did not quit within 2 minutes: nothing changed, starting the old launcher"
          Push "busy"
          Call SuResult
          SplashWin::Done "Update postponed. Opening the launcher${U+2026}"
          Exec `"$INSTDIR\${EXE}"`
          Sleep 1500
        ${EndIf}
      !endif
      SetErrorLevel 2
      Quit
    ${EndIf}
    ; topmost: the setup's own window is hidden under the (topmost) splash, so the question must come up over it
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST|MB_SETFOREGROUND "$(StillRunning)" /SD IDCANCEL IDRETRY retry
    Quit
FunctionEnd
!macroend
!insertmacro WAIT_CLOSED ""
!insertmacro WAIT_CLOSED "un."

Function LaunchLauncher
  Exec `"$INSTDIR\${EXE}"`
FunctionEnd

; (1.7.6) the self-update's log line and result file (best effort: a folder that cannot be written changes nothing else)
Function SuLogLine
  Exch $R9
  Push $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  Push $R6
  ${If} $SuLog == ""
    CreateDirectory "${SUDIR}"
    ClearErrors
    FileOpen $SuLog "${SUDIR}\setup-update.log" a
    ${If} ${Errors}
      StrCpy $SuLog ""
    ${Else}
      FileSeek $SuLog 0 END $R0
      ${If} $R0 == 0
        FileWriteWord $SuLog 0xFEFF
      ${EndIf}
    ${EndIf}
  ${EndIf}
  ${If} $SuLog != ""
    ${GetTime} "" "L" $R0 $R1 $R2 $R3 $R4 $R5 $R6
    FileWriteUTF16LE $SuLog "$R2-$R1-$R0 $R4:$R5:$R6 $R9$\r$\n"
  ${EndIf}
  Pop $R6
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
  Pop $R9
FunctionEnd

; the result the next launcher start reads: ok | busy | failed (plain ASCII, one word)
Function SuResult
  Exch $R9
  Push $R0
  CreateDirectory "${SUDIR}"
  ClearErrors
  FileOpen $R0 "${SUDIR}\self-update-result.txt" w
  ${IfNot} ${Errors}
    FileWrite $R0 "$R9$\r$\n"
    FileClose $R0
  ${EndIf}
  Pop $R0
  Pop $R9
FunctionEnd

; /RELAUNCH (with /S, from the launcher's self-update): start the new launcher once the files are in place
; (1.7.6: also when some files could not be written, see the Install section: then 'failed' is recorded and whatever
; launcher the folder holds is started, so the player is never left with nothing)
Function .onInstSuccess
  ${If} $SelfUpd == 1
    ${If} $SuRes == "ok"
      SplashWin::Done "Ready! Opening the launcher${U+2026}"
    ${Else}
      SplashWin::Done "Update did not finish. Opening the launcher${U+2026}"
    ${EndIf}
    ${SULOG} "starting the launcher: $INSTDIR\${EXE}"
    Exec `"$INSTDIR\${EXE}"`
    Sleep 1500
    ${SULOG} "setup done"
    ${If} $SuLog != ""
      FileClose $SuLog
    ${EndIf}
  ${EndIf}
  ; the one-click setup started the launcher already, at the end of the Install section, under the splash's last words
FunctionEnd

; (1.7.6) an install that aborted: the old launcher (or what is left of it) is started all the same
Function .onInstFailed
  ${If} $SelfUpd == 1
    ${SULOG} "the setup failed: starting the launcher that is there"
    Push "failed"
    Call SuResult
    SplashWin::Done "Update failed. Opening the launcher${U+2026}"
    Exec `"$INSTDIR\${EXE}"`
    Sleep 1500
  ${EndIf}
FunctionEnd

; Roy 10.11: the splash instead of the wizard window (never in a silent run: .onGUIInit is not called then). If the
; plugin cannot show it, the setup's own one-window installer stays as it was.
Function SplashGUIInit
  SplashWin::Show "Installing${U+2026}"
FunctionEnd

Function .onInit
  ; no language box: Hebrew when Windows is in Hebrew, English otherwise (the launcher itself asks for its language)
  StrCpy $LANGUAGE ${LANG_ENGLISH}
  System::Call 'kernel32::GetUserDefaultUILanguage() i.r0'
  IntOp $0 $0 & 0x3ff
  ${If} $0 == 13
    StrCpy $LANGUAGE ${LANG_HEBREW}
  ${EndIf}
  ; (1.7.6) /S /RELAUNCH: the launcher's own self-update
  StrCpy $SelfUpd 0
  StrCpy $SuLog ""
  StrCpy $SuRes ""
  ${If} ${Silent}
    ${GetParameters} $R0
    ClearErrors
    ${GetOptions} $R0 "/RELAUNCH" $R1
    ${IfNot} ${Errors}
      StrCpy $SelfUpd 1
    ${EndIf}
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
FunctionEnd

; ---- install / upgrade ----
Section "Install"
  SetShellVarContext current
  StrCpy $Upgrade 0
  ${If} ${FileExists} "$INSTDIR\${EXE}"
    StrCpy $Upgrade 1
  ${EndIf}
  ; (1.7.6) the self-update shows itself from the first moment: the splash alone (a silent setup has no window)
  ${If} $SelfUpd == 1
    ; (the bar starts moving once the files go in: it does not run ahead while the old launcher is still closing)
    SplashWin::Show "Updating${U+2026}"
    ${SULOG} "self-update to launcher ${VERSION} in $INSTDIR: waiting for the launcher to quit"
  ${EndIf}
  Call WaitClosed
  ${If} $SelfUpd == 1
    SplashWin::Progress "10"
    ${SULOG} "the launcher has quit: installing"
  ${EndIf}
  SetOutPath "$INSTDIR"
  ; an upgrade replaces the launcher's own app folder and runtime language packs (nothing of the game or the saves
  ; lives under $INSTDIR: the game is in its own folder and the saves in %APPDATA%\SerpentsOath)
  RMDir /r "$INSTDIR\resources\app"
  RMDir /r "$INSTDIR\locales"
  ClearErrors
  File /r "${STAGE}/*"
  ; (1.7.6) a silent setup skips a file it cannot write (and sets the error flag): say so in the result; the launcher
  ; is still started at the end (.onInstSuccess) and the next one reports the update as not finished
  ${If} ${Errors}
    StrCpy $SuRes "failed"
    ${SULOG} "some launcher files could not be written"
  ${Else}
    StrCpy $SuRes "ok"
  ${EndIf}
  ${If} $SelfUpd == 1
    SplashWin::Progress "85"
  ${EndIf}
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ; shortcuts: always on a normal install; a silent upgrade (the self-update) only refreshes the ones still there
  ${If} $Upgrade == 0
  ${OrIfNot} ${Silent}
  ${OrIf} ${FileExists} "$SMPROGRAMS\${APPNAME}.lnk"
    CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  ${EndIf}
  ${If} $Upgrade == 0
  ${OrIfNot} ${Silent}
  ${OrIf} ${FileExists} "$DESKTOP\${APPNAME}.lnk"
    CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  ${EndIf}

  WriteRegStr HKCU "${APPKEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${APPKEY}" "Version" "${VERSION}"
  WriteRegStr HKCU "${APPKEY}" "InstallerLanguage" "$LANGUAGE"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "URLInfoAbout" "https://serpents-oath.github.io/"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" "$0"
  ${If} $SelfUpd == 1
    SplashWin::Progress "95"
    ${SULOG} "files and registry done: result $SuRes"
    Push $SuRes
    Call SuResult
  ${EndIf}

  ; the one-click setup: straight into the launcher. The splash says so (bar full, no longer topmost so the launcher
  ; comes up over it) and stays a moment while the launcher starts; then the setup closes and the splash fades out.
  ${IfNot} ${Silent}
    SplashWin::Done "Ready! Opening the launcher${U+2026}"
    Exec `"$INSTDIR\${EXE}"`
    Sleep 1500
  ${EndIf}
SectionEnd

; ---- uninstall ----
Section "un.$(UnMain)" SecUnMain
  SectionIn RO
  SetShellVarContext current
  Call un.WaitClosed
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  ; exactly the files this setup installed (list generated at build time), then the folders if they are empty
  RMDir /r "$INSTDIR\resources\app"
  !include "${UNINSTLIST}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "${APPKEY}"
  DeleteRegKey /ifempty HKCU "Software\SerpentsOath"
SectionEnd

; Remove one game installation the launcher made: only a folder that holds the launcher's marker file, and inside it
; only the names the launcher itself creates (the folder itself goes only if that leaves it empty).
Function un.RemoveGameAt
  Exch $R0
  ${If} $R0 != ""
  ${AndIf} ${FileExists} "$R0\${MARKER}"
    RMDir /r "$R0\game"
    RMDir /r "$R0\.so-staging"
    RMDir /r "$R0\.so-backup"
    Delete "$R0\.so-journal.json"
    Delete "$R0\.so-update.lock"
    Delete "$R0\${MARKER}"
    RMDir "$R0"
  ${EndIf}
  Pop $R0
FunctionEnd

Section /o "un.$(UnData)" SecUnData
  SetShellVarContext current
  MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "$(UnDataSure)" /SD IDYES IDYES +2
  Return
  ; where the player installed the game: "installDir" in %APPDATA%\SerpentsOath\launcher\state.json (UTF-8 JSON),
  ; read with PowerShell into a UTF-16 file so non-English folder names survive
  StrCpy $1 ""
  InitPluginsDir
  System::Call 'kernel32::SetEnvironmentVariable(t "SO_GAMEDIR_OUT", t "$PLUGINSDIR\gamedir.txt")'
  nsExec::Exec `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "$$p = Join-Path $$env:APPDATA 'SerpentsOath\launcher\state.json'; if (Test-Path -LiteralPath $$p) { $$d = (Get-Content -Raw -Encoding UTF8 -LiteralPath $$p | ConvertFrom-Json).installDir; if ($$d) { [IO.File]::WriteAllText($$env:SO_GAMEDIR_OUT, [string]$$d, (New-Object Text.UnicodeEncoding $$false, $$false)) } }"`
  Pop $0
  ClearErrors
  FileOpen $0 "$PLUGINSDIR\gamedir.txt" r
  ${IfNot} ${Errors}
    FileReadUTF16LE $0 $1 1024
    FileClose $0
  ${EndIf}
  Push $1
  Call un.RemoveGameAt
  Push "${GAMEDEFAULT}"
  Call un.RemoveGameAt
  ; saves, settings and the launcher's state
  ${If} $APPDATA != ""
    RMDir /r "${USERDATA}"
  ${EndIf}
SectionEnd
