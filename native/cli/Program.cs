using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

internal static class ClipdeskCli
{
    private const int STD_INPUT_HANDLE = -10;
    private const int STD_OUTPUT_HANDLE = -11;
    private const uint ENABLE_PROCESSED_INPUT = 0x0001;
    private const uint ENABLE_LINE_INPUT = 0x0002;
    private const uint ENABLE_ECHO_INPUT = 0x0004;
    private const uint ENABLE_VIRTUAL_TERMINAL_INPUT = 0x0200;
    private const uint ENABLE_VIRTUAL_TERMINAL_PROCESSING = 0x0004;
    private const uint DISABLE_NEWLINE_AUTO_RETURN = 0x0008;
    private const uint EXTENDED_STARTUPINFO_PRESENT = 0x00080000;
    private const int PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE = 0x00020016;
    private const uint INFINITE = 0xFFFFFFFF;
    private static readonly IntPtr INVALID_HANDLE_VALUE = new IntPtr(-1);

    [StructLayout(LayoutKind.Sequential)]
    private struct COORD
    {
        public short X;
        public short Y;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct SMALL_RECT
    {
        public short Left;
        public short Top;
        public short Right;
        public short Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct CONSOLE_SCREEN_BUFFER_INFO
    {
        public COORD dwSize;
        public COORD dwCursorPosition;
        public ushort wAttributes;
        public SMALL_RECT srWindow;
        public COORD dwMaximumWindowSize;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct STARTUPINFO
    {
        public int cb;
        public string lpReserved;
        public string lpDesktop;
        public string lpTitle;
        public int dwX;
        public int dwY;
        public int dwXSize;
        public int dwYSize;
        public int dwXCountChars;
        public int dwYCountChars;
        public int dwFillAttribute;
        public int dwFlags;
        public short wShowWindow;
        public short cbReserved2;
        public IntPtr lpReserved2;
        public IntPtr hStdInput;
        public IntPtr hStdOutput;
        public IntPtr hStdError;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct STARTUPINFOEX
    {
        public STARTUPINFO StartupInfo;
        public IntPtr lpAttributeList;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct PROCESS_INFORMATION
    {
        public IntPtr hProcess;
        public IntPtr hThread;
        public int dwProcessId;
        public int dwThreadId;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr GetStdHandle(int nStdHandle);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetConsoleMode(IntPtr hConsoleHandle, out uint lpMode);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool SetConsoleMode(IntPtr hConsoleHandle, uint dwMode);

    [DllImport("kernel32.dll")]
    private static extern uint GetConsoleCP();

    [DllImport("kernel32.dll")]
    private static extern bool SetConsoleCP(uint wCodePageID);

    [DllImport("kernel32.dll")]
    private static extern uint GetConsoleOutputCP();

    [DllImport("kernel32.dll")]
    private static extern bool SetConsoleOutputCP(uint wCodePageID);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetConsoleScreenBufferInfo(IntPtr hConsoleOutput, out CONSOLE_SCREEN_BUFFER_INFO lpConsoleScreenBufferInfo);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CreatePipe(out IntPtr hReadPipe, out IntPtr hWritePipe, IntPtr lpPipeAttributes, int nSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool WriteFile(IntPtr hFile, byte[] lpBuffer, uint nNumberOfBytesToWrite, out uint lpNumberOfBytesWritten, IntPtr lpOverlapped);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool ReadFile(IntPtr hFile, byte[] lpBuffer, uint nNumberOfBytesToRead, out uint lpNumberOfBytesRead, IntPtr lpOverlapped);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr hObject);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern int CreatePseudoConsole(COORD size, IntPtr hInput, IntPtr hOutput, uint dwFlags, out IntPtr phPC);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern int ResizePseudoConsole(IntPtr hPC, COORD size);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern void ClosePseudoConsole(IntPtr hPC);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool InitializeProcThreadAttributeList(IntPtr lpAttributeList, int dwAttributeCount, int dwFlags, ref IntPtr lpSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool UpdateProcThreadAttribute(IntPtr lpAttributeList, uint dwFlags, IntPtr Attribute, IntPtr lpValue, IntPtr cbSize, IntPtr lpPreviousValue, IntPtr lpReturnSize);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern void DeleteProcThreadAttributeList(IntPtr lpAttributeList);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CreateProcessW(
        string lpApplicationName,
        string lpCommandLine,
        IntPtr lpProcessAttributes,
        IntPtr lpThreadAttributes,
        bool bInheritHandles,
        uint dwCreationFlags,
        IntPtr lpEnvironment,
        string lpCurrentDirectory,
        ref STARTUPINFOEX lpStartupInfo,
        out PROCESS_INFORMATION lpProcessInformation);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern uint WaitForSingleObject(IntPtr hHandle, uint dwMilliseconds);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool GetExitCodeProcess(IntPtr hProcess, out uint lpExitCode);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool FreeConsole();

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool AttachConsole(int dwProcessId);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateFileW(string lpFileName, uint dwDesiredAccess, uint dwShareMode, IntPtr lpSecurityAttributes, uint dwCreationDisposition, uint dwFlagsAndAttributes, IntPtr hTemplateFile);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool WriteConsoleInputW(IntPtr hConsoleInput, INPUT_RECORD[] lpBuffer, uint nLength, out uint lpNumberOfEventsWritten);

    [StructLayout(LayoutKind.Explicit)]
    private struct INPUT_RECORD
    {
        [FieldOffset(0)] public ushort EventType;
        [FieldOffset(4)] public KEY_EVENT_RECORD KeyEvent;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KEY_EVENT_RECORD
    {
        public int bKeyDown;
        public ushort wRepeatCount;
        public ushort wVirtualKeyCode;
        public ushort wVirtualScanCode;
        public ushort UnicodeChar;
        public uint dwControlKeyState;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern short VkKeyScanW(char ch);

    [DllImport("user32.dll")]
    private static extern uint MapVirtualKeyW(uint uCode, uint uMapType);

    [StructLayout(LayoutKind.Sequential)]
    private struct PROCESS_BASIC_INFORMATION
    {
        public IntPtr Reserved1;
        public IntPtr PebBaseAddress;
        public IntPtr Reserved2_0;
        public IntPtr Reserved2_1;
        public IntPtr UniqueProcessId;
        public IntPtr Reserved3;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct UNICODE_STRING
    {
        public ushort Length;
        public ushort MaximumLength;
        public IntPtr Buffer;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, int dwProcessId);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool ReadProcessMemory(IntPtr hProcess, IntPtr lpBaseAddress, byte[] lpBuffer, int dwSize, out int lpNumberOfBytesRead);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool IsWow64Process(IntPtr hProcess, out bool wow64Process);

    [DllImport("ntdll.dll")]
    private static extern int NtQueryInformationProcess(IntPtr processHandle, int processInformationClass, ref PROCESS_BASIC_INFORMATION processInformation, int processInformationLength, out int returnLength);

    private static readonly object InputLock = new object();
    private static volatile bool _running = true;
    private static IntPtr _pipeInWrite = IntPtr.Zero;

    private static int Main(string[] args)
    {
        if (args.Length == 2 && args[0] == "--inject")
        {
            return InjectIntoConsole(args[1]);
        }
        if (args.Length >= 2 && args[0] == "--probe-consoles")
        {
            return ProbeConsoles(args);
        }
        if (args.Length == 0 || args[0] == "-h" || args[0] == "--help" || args[0] == "help")
        {
            PrintUsage();
            return args.Length == 0 ? 1 : 0;
        }

        string agent;
        string[] binaryCandidates;
        if (!TryMapAgent(args[0], out agent, out binaryCandidates))
        {
            Console.Error.WriteLine("clipdesk: unsupported agent '" + args[0] + "'. Use: agy, claude, codex, grok, or devin.");
            return 1;
        }

        var resolved = FindExecutable(binaryCandidates);
        if (resolved == null)
        {
            Console.Error.WriteLine("clipdesk: could not find '" + binaryCandidates[0] + "' on PATH.");
            return 1;
        }

        var extraArgs = new string[args.Length - 1];
        Array.Copy(args, 1, extraArgs, 0, extraArgs.Length);
        var commandLine = BuildCommandLine(resolved, extraArgs);
        var ptyId = Guid.NewGuid().ToString("N");
        Environment.SetEnvironmentVariable("CLIPDESK_PTY_ID", ptyId);

        var hStdIn = GetStdHandle(STD_INPUT_HANDLE);
        var hStdOut = GetStdHandle(STD_OUTPUT_HANDLE);

        uint oldInMode = 0;
        uint oldOutMode = 0;
        var hasInConsole = hStdIn != INVALID_HANDLE_VALUE && GetConsoleMode(hStdIn, out oldInMode);
        var hasOutConsole = hStdOut != INVALID_HANDLE_VALUE && GetConsoleMode(hStdOut, out oldOutMode);
        var oldInCp = GetConsoleCP();
        var oldOutCp = GetConsoleOutputCP();

        IntPtr hPipeInRead = IntPtr.Zero;
        IntPtr hPipeInWrite = IntPtr.Zero;
        IntPtr hPipeOutRead = IntPtr.Zero;
        IntPtr hPipeOutWrite = IntPtr.Zero;
        IntPtr hPC = IntPtr.Zero;
        IntPtr attrList = IntPtr.Zero;
        var pi = new PROCESS_INFORMATION();

        try
        {
            SetConsoleCP(65001);
            SetConsoleOutputCP(65001);
            if (hasInConsole)
            {
                var rawIn = (oldInMode | ENABLE_VIRTUAL_TERMINAL_INPUT) & ~(ENABLE_PROCESSED_INPUT | ENABLE_LINE_INPUT | ENABLE_ECHO_INPUT);
                SetConsoleMode(hStdIn, rawIn);
                Console.TreatControlCAsInput = true;
            }
            if (hasOutConsole)
            {
                SetConsoleMode(hStdOut, oldOutMode | ENABLE_VIRTUAL_TERMINAL_PROCESSING | DISABLE_NEWLINE_AUTO_RETURN);
            }

            if (!CreatePipe(out hPipeInRead, out hPipeInWrite, IntPtr.Zero, 0) ||
                !CreatePipe(out hPipeOutRead, out hPipeOutWrite, IntPtr.Zero, 0))
            {
                Console.Error.WriteLine("clipdesk: failed to create ConPTY pipes (" + Marshal.GetLastWin32Error() + ").");
                return 1;
            }

            _pipeInWrite = hPipeInWrite;
            var initialSize = ReadConsoleSize(hStdOut, hasOutConsole);
            var hr = CreatePseudoConsole(initialSize, hPipeInRead, hPipeOutWrite, 0, out hPC);
            if (hr != 0)
            {
                Console.Error.WriteLine("clipdesk: CreatePseudoConsole failed (0x" + hr.ToString("X8") + ").");
                return 1;
            }

            var listSize = IntPtr.Zero;
            InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref listSize);
            attrList = Marshal.AllocHGlobal(listSize);
            if (!InitializeProcThreadAttributeList(attrList, 1, 0, ref listSize) ||
                !UpdateProcThreadAttribute(attrList, 0, (IntPtr)PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE, hPC, (IntPtr)IntPtr.Size, IntPtr.Zero, IntPtr.Zero))
            {
                Console.Error.WriteLine("clipdesk: failed to attach ConPTY attribute list.");
                return 1;
            }

            var siEx = new STARTUPINFOEX();
            siEx.StartupInfo.cb = Marshal.SizeOf(typeof(STARTUPINFOEX));
            // Prevent CreateProcess from copying the parent's redirected stdio handles instead of ConPTY.
            siEx.StartupInfo.dwFlags = 0x00000100;
            siEx.StartupInfo.hStdInput = IntPtr.Zero;
            siEx.StartupInfo.hStdOutput = IntPtr.Zero;
            siEx.StartupInfo.hStdError = IntPtr.Zero;
            siEx.lpAttributeList = attrList;

            if (!CreateProcessW(null, commandLine, IntPtr.Zero, IntPtr.Zero, false, EXTENDED_STARTUPINFO_PRESENT, IntPtr.Zero, Environment.CurrentDirectory, ref siEx, out pi))
            {
                Console.Error.WriteLine("clipdesk: failed to start " + resolved + " (Win32 error " + Marshal.GetLastWin32Error() + ").");
                return 1;
            }

            // Parent drops child's end of the pipes immediately so ClosePseudoConsole triggers EOF on output read.
            CloseHandle(hPipeInRead);
            hPipeInRead = IntPtr.Zero;
            CloseHandle(hPipeOutWrite);
            hPipeOutWrite = IntPtr.Zero;

            var outputThread = new Thread(() => PumpOutput(hPipeOutRead, hStdOut)) { IsBackground = true };
            outputThread.Start();

            var inputThread = new Thread(() => PumpStdin(hStdIn)) { IsBackground = true };
            inputThread.Start();

            Thread resizeThread = null;
            if (hasOutConsole)
            {
                resizeThread = new Thread(() => WatchResize(hStdOut, hPC, initialSize)) { IsBackground = true };
                resizeThread.Start();
            }

            var pipeThread = new Thread(() => RunControlPipe(ptyId, agent, Environment.CurrentDirectory, pi.dwProcessId)) { IsBackground = true };
            pipeThread.Start();

            WaitForSingleObject(pi.hProcess, INFINITE);
            uint exitCode = 0;
            GetExitCodeProcess(pi.hProcess, out exitCode);

            _running = false;
            if (hPC != IntPtr.Zero)
            {
                ClosePseudoConsole(hPC);
                hPC = IntPtr.Zero;
            }
            outputThread.Join(1200);
            return unchecked((int)exitCode);
        }
        finally
        {
            _running = false;
            if (attrList != IntPtr.Zero)
            {
                DeleteProcThreadAttributeList(attrList);
                Marshal.FreeHGlobal(attrList);
            }
            if (pi.hThread != IntPtr.Zero) CloseHandle(pi.hThread);
            if (pi.hProcess != IntPtr.Zero) CloseHandle(pi.hProcess);
            if (hPC != IntPtr.Zero) ClosePseudoConsole(hPC);
            if (hPipeInRead != IntPtr.Zero) CloseHandle(hPipeInRead);
            if (hPipeInWrite != IntPtr.Zero) CloseHandle(hPipeInWrite);
            if (hPipeOutRead != IntPtr.Zero) CloseHandle(hPipeOutRead);
            if (hPipeOutWrite != IntPtr.Zero) CloseHandle(hPipeOutWrite);
            if (hasInConsole) SetConsoleMode(hStdIn, oldInMode);
            if (hasOutConsole) SetConsoleMode(hStdOut, oldOutMode);
            if (oldInCp != 0) SetConsoleCP(oldInCp);
            if (oldOutCp != 0) SetConsoleOutputCP(oldOutCp);
        }
    }

    private static bool WriteConsoleEvents(IntPtr hConIn, INPUT_RECORD[] recs)
    {
        int offset = 0;
        while (offset < recs.Length)
        {
            int count = Math.Min(64, recs.Length - offset);
            var slice = recs;
            if (offset > 0 || count < recs.Length)
            {
                slice = new INPUT_RECORD[count];
                Array.Copy(recs, offset, slice, 0, count);
            }
            uint written;
            if (!WriteConsoleInputW(hConIn, slice, (uint)count, out written) || written != (uint)count) return false;
            offset += count;
            if (offset < recs.Length) Thread.Sleep(4);
        }
        return true;
    }

    private static bool SendConsoleChars(IntPtr hConIn, string text, uint controlState)
    {
        if (String.IsNullOrEmpty(text)) return true;
        var recs = new INPUT_RECORD[text.Length * 2];
        for (int i = 0; i < text.Length; i++)
        {
            char c = text[i];
            ushort vk = 0;
            ushort sc = 0;
            uint ctl = controlState;
            if (c == '\r')
            {
                vk = 0x0D;
                sc = 0x1C;
            }
            else if (controlState == 0)
            {
                short vks = VkKeyScanW(c);
                if (vks != -1 && (vks & 0x600) == 0)
                {
                    vk = (ushort)(vks & 0xFF);
                    sc = (ushort)MapVirtualKeyW(vk, 0);
                    if ((vks & 0x100) != 0) ctl = 0x0010u;
                }
            }
            recs[i * 2] = new INPUT_RECORD
            {
                EventType = 1,
                KeyEvent = new KEY_EVENT_RECORD { bKeyDown = 1, wRepeatCount = 1, wVirtualKeyCode = vk, wVirtualScanCode = sc, UnicodeChar = (ushort)c, dwControlKeyState = ctl }
            };
            recs[i * 2 + 1] = new INPUT_RECORD
            {
                EventType = 1,
                KeyEvent = new KEY_EVENT_RECORD { bKeyDown = 0, wRepeatCount = 1, wVirtualKeyCode = vk, wVirtualScanCode = sc, UnicodeChar = (ushort)c, dwControlKeyState = ctl }
            };
        }
        return WriteConsoleEvents(hConIn, recs);
    }

    private static int InjectIntoConsole(string pidArg)
    {
        int pid;
        if (!int.TryParse(pidArg, out pid) || pid <= 0) return 1;
        Console.InputEncoding = new UTF8Encoding(false);
        var raw = Console.In.ReadToEnd().TrimStart('\uFEFF');
        if (String.IsNullOrEmpty(raw)) return 1;
        var normalized = raw.Replace("\r\n", "\n").Replace("\r", "\n");

        FreeConsole();
        if (!AttachConsole(pid)) return 2;
        var hConIn = CreateFileW("CONIN$", 0xC0000000u, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
        if (hConIn == INVALID_HANDLE_VALUE)
        {
            FreeConsole();
            return 3;
        }
        try
        {
            uint mode;
            if (!GetConsoleMode(hConIn, out mode)) return 4;
            var lines = normalized.Split('\n');
            for (int i = 0; i < lines.Length; i++)
            {
                if (i > 0)
                {
                    if (!SendConsoleChars(hConIn, "\r", 0x0010)) return 5;
                    Thread.Sleep(25);
                }
                if (!SendConsoleChars(hConIn, lines[i], 0)) return 5;
            }
            // Wait past TUI paste-burst timers (e.g. Codex/Ink) so Enter submits instead of inserting a newline.
            Thread.Sleep(280);
            if (!SendConsoleChars(hConIn, "\r", 0)) return 5;
            return 0;
        }
        finally
        {
            CloseHandle(hConIn);
            FreeConsole();
        }
    }

    private static string TryGetProcessCwd(int pid)
    {
        if (IntPtr.Size != 8) return "";
        var hProcess = OpenProcess(0x0410u, false, pid);
        if (hProcess == IntPtr.Zero) return "";
        try
        {
            bool isWow64;
            if (IsWow64Process(hProcess, out isWow64) && isWow64) return "";
            var pbi = new PROCESS_BASIC_INFORMATION();
            int retLen;
            if (NtQueryInformationProcess(hProcess, 0, ref pbi, Marshal.SizeOf(typeof(PROCESS_BASIC_INFORMATION)), out retLen) != 0 || pbi.PebBaseAddress == IntPtr.Zero) return "";
            var ptrBuf = new byte[8];
            int read;
            if (!ReadProcessMemory(hProcess, new IntPtr(pbi.PebBaseAddress.ToInt64() + 0x20), ptrBuf, ptrBuf.Length, out read)) return "";
            var procParams = new IntPtr(BitConverter.ToInt64(ptrBuf, 0));
            if (procParams == IntPtr.Zero) return "";
            var usBuf = new byte[Marshal.SizeOf(typeof(UNICODE_STRING))];
            if (!ReadProcessMemory(hProcess, new IntPtr(procParams.ToInt64() + 0x38), usBuf, usBuf.Length, out read)) return "";
            ushort len = BitConverter.ToUInt16(usBuf, 0);
            var strPtr = new IntPtr(BitConverter.ToInt64(usBuf, 8));
            if (len == 0 || len > 4096 || strPtr == IntPtr.Zero) return "";
            var strBuf = new byte[len];
            if (!ReadProcessMemory(hProcess, strPtr, strBuf, len, out read) || read <= 0) return "";
            return Encoding.Unicode.GetString(strBuf, 0, read).Replace("\r", "").Replace("\n", "").Replace("|", "");
        }
        catch { return ""; }
        finally { CloseHandle(hProcess); }
    }

    private static int ProbeConsoles(string[] args)
    {
        var valid = new List<string>();
        for (int i = 1; i < args.Length; i++)
        {
            int pid;
            if (!int.TryParse(args[i], out pid) || pid <= 0) continue;
            FreeConsole();
            if (!AttachConsole(pid)) continue;
            var hConIn = CreateFileW("CONIN$", 0xC0000000u, 3, IntPtr.Zero, 3, 0, IntPtr.Zero);
            if (hConIn != INVALID_HANDLE_VALUE)
            {
                uint mode;
                if (GetConsoleMode(hConIn, out mode)) valid.Add(pid + "|" + TryGetProcessCwd(pid));
                CloseHandle(hConIn);
            }
            FreeConsole();
        }
        foreach (var line in valid) Console.WriteLine(line);
        return 0;
    }

    private static void PrintUsage()
    {
        Console.WriteLine("Clipdesk CLI Wrapper — 2-way sync between your terminal and Clipdesk Notch");
        Console.WriteLine();
        Console.WriteLine("Usage:");
        Console.WriteLine("  clipdesk agy [args...]          Start Antigravity CLI synced with Clipdesk");
        Console.WriteLine("  clipdesk claude [args...]       Start Claude Code synced with Clipdesk");
        Console.WriteLine("  clipdesk codex [args...]        Start Codex CLI synced with Clipdesk");
        Console.WriteLine("  clipdesk grok [args...]         Start Grok Build synced with Clipdesk");
        Console.WriteLine("  clipdesk devin [args...]        Start Devin CLI synced with Clipdesk");
    }

    private static bool TryMapAgent(string arg, out string agent, out string[] candidates)
    {
        switch (arg.ToLowerInvariant())
        {
            case "agy":
            case "antigravity":
                agent = "antigravity";
                candidates = new[] { "agy.exe", "agy.cmd" };
                return true;
            case "claude":
                agent = "claude";
                candidates = new[] { "claude.exe", "claude.cmd" };
                return true;
            case "codex":
                agent = "codex";
                candidates = new[] { "codex.exe", "codex.cmd" };
                return true;
            case "grok":
                agent = "grok";
                candidates = new[] { "grok.exe", "grok.cmd" };
                return true;
            case "devin":
                agent = "devin";
                candidates = new[] { "devin.exe", "devin.cmd" };
                return true;
            default:
                agent = null;
                candidates = null;
                return false;
        }
    }

    private static string FindExecutable(string[] names)
    {
        var dirs = new List<string>();
        var home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        if (!String.IsNullOrEmpty(home)) dirs.Add(Path.Combine(home, ".local", "bin"));
        var appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        if (!String.IsNullOrEmpty(appData)) dirs.Add(Path.Combine(appData, "npm"));
        var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (var entry in pathEnv.Split(';'))
        {
            if (!String.IsNullOrWhiteSpace(entry)) dirs.Add(entry.Trim());
        }

        foreach (var dir in dirs)
        {
            if (!Path.IsPathRooted(dir)) continue;
            foreach (var name in names)
            {
                var candidate = Path.Combine(dir, name);
                if (File.Exists(candidate)) return candidate;
            }
        }
        return null;
    }

    private static string QuoteArg(string value)
    {
        if (value == null) return "\"\"";
        if (value.Length > 0 && value.IndexOfAny(new[] { ' ', '\t', '\n', '\v', '"' }) < 0) return value;
        var sb = new StringBuilder("\"");
        var backslashes = 0;
        foreach (var ch in value)
        {
            if (ch == '\\')
            {
                backslashes++;
            }
            else if (ch == '"')
            {
                sb.Append('\\', backslashes * 2 + 1);
                sb.Append('"');
                backslashes = 0;
            }
            else
            {
                if (backslashes > 0) sb.Append('\\', backslashes);
                sb.Append(ch);
                backslashes = 0;
            }
        }
        if (backslashes > 0) sb.Append('\\', backslashes * 2);
        sb.Append('"');
        return sb.ToString();
    }

    private static string BuildCommandLine(string resolved, string[] args)
    {
        var ext = Path.GetExtension(resolved);
        if (String.Equals(ext, ".cmd", StringComparison.OrdinalIgnoreCase) || String.Equals(ext, ".bat", StringComparison.OrdinalIgnoreCase))
        {
            var comspec = Environment.GetEnvironmentVariable("ComSpec");
            if (String.IsNullOrEmpty(comspec)) comspec = "cmd.exe";
            var inner = new StringBuilder(QuoteArg(resolved));
            foreach (var arg in args) inner.Append(' ').Append(QuoteArg(arg));
            return QuoteArg(comspec) + " /d /s /c \"" + inner.ToString() + "\"";
        }
        var sb = new StringBuilder(QuoteArg(resolved));
        foreach (var arg in args) sb.Append(' ').Append(QuoteArg(arg));
        return sb.ToString();
    }

    private static COORD ReadConsoleSize(IntPtr hStdOut, bool hasConsole)
    {
        if (hasConsole)
        {
            CONSOLE_SCREEN_BUFFER_INFO csbi;
            if (GetConsoleScreenBufferInfo(hStdOut, out csbi))
            {
                var w = (short)Math.Max(20, csbi.srWindow.Right - csbi.srWindow.Left + 1);
                var h = (short)Math.Max(6, csbi.srWindow.Bottom - csbi.srWindow.Top + 1);
                return new COORD { X = w, Y = h };
            }
        }
        return new COORD { X = 120, Y = 30 };
    }

    private static void WatchResize(IntPtr hStdOut, IntPtr hPC, COORD last)
    {
        while (_running)
        {
            Thread.Sleep(150);
            if (!_running) break;
            var current = ReadConsoleSize(hStdOut, true);
            if (current.X != last.X || current.Y != last.Y)
            {
                last = current;
                ResizePseudoConsole(hPC, current);
            }
        }
    }

    private static void PumpOutput(IntPtr hPipeOutRead, IntPtr hStdOut)
    {
        var buf = new byte[8192];
        while (true)
        {
            uint read;
            if (!ReadFile(hPipeOutRead, buf, (uint)buf.Length, out read, IntPtr.Zero) || read == 0) break;
            uint written;
            uint offset = 0;
            while (offset < read)
            {
                var chunk = buf;
                if (offset > 0)
                {
                    chunk = new byte[read - offset];
                    Buffer.BlockCopy(buf, (int)offset, chunk, 0, chunk.Length);
                }
                if (!WriteFile(hStdOut, chunk, read - offset, out written, IntPtr.Zero) || written == 0) break;
                offset += written;
            }
        }
    }

    private static void PumpStdin(IntPtr hStdIn)
    {
        var buf = new byte[4096];
        while (_running)
        {
            uint read;
            if (!ReadFile(hStdIn, buf, (uint)buf.Length, out read, IntPtr.Zero) || read == 0) break;
            var chunk = new byte[read];
            Buffer.BlockCopy(buf, 0, chunk, 0, (int)read);
            WriteInputBytes(chunk);
        }
    }

    private static void WriteInputBytes(byte[] data)
    {
        if (data == null || data.Length == 0 || !_running) return;
        lock (InputLock)
        {
            if (!_running || _pipeInWrite == IntPtr.Zero) return;
            uint written;
            WriteFile(_pipeInWrite, data, (uint)data.Length, out written, IntPtr.Zero);
        }
    }

    private static void InjectNotchInput(string text)
    {
        if (String.IsNullOrEmpty(text) || !_running) return;
        var utf8 = new UTF8Encoding(false);
        var normalized = text.Replace("\r\n", "\n").Replace("\r", "\n");
        var payload = normalized.IndexOf('\n') >= 0
            ? "\x1b[200~" + normalized + "\x1b[201~"
            : normalized;
        WriteInputBytes(utf8.GetBytes(payload));
        Thread.Sleep(280);
        WriteInputBytes(new byte[] { 0x0d });
    }

    private static string ResolvePtyPipeName()
    {
        var overrideChannel = Environment.GetEnvironmentVariable("CLIPDESK_AGENT_CHANNEL");
        string key = null;
        if (!String.IsNullOrWhiteSpace(overrideChannel))
        {
            key = overrideChannel.Trim();
        }
        else
        {
            var userData = Environment.GetEnvironmentVariable("CLIPDESK_USER_DATA");
            if (String.IsNullOrWhiteSpace(userData))
            {
                userData = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Clipdesk");
            }
            var channelFile = Path.Combine(userData, "agent-channel");
            if (!File.Exists(channelFile)) return null;
            key = File.ReadAllText(channelFile, Encoding.UTF8).Trim();
        }
        return String.IsNullOrEmpty(key) ? null : "clipdesk-pty-" + key;
    }

    private static void RunControlPipe(string ptyId, string agent, string cwd, int pid)
    {
        var utf8 = new UTF8Encoding(false);
        var json = new JavaScriptSerializer();
        while (_running)
        {
            try
            {
                var pipeName = ResolvePtyPipeName();
                if (pipeName == null)
                {
                    Thread.Sleep(1500);
                    continue;
                }

                using (var pipe = new NamedPipeClientStream(".", pipeName, PipeDirection.InOut))
                {
                    pipe.Connect(1500);
                    var hello = json.Serialize(new Dictionary<string, object>
                    {
                        { "type", "hello" },
                        { "ptyId", ptyId },
                        { "agent", agent },
                        { "cwd", cwd },
                        { "pid", pid }
                    }) + "\n";
                    var helloBytes = utf8.GetBytes(hello);
                    pipe.Write(helloBytes, 0, helloBytes.Length);
                    pipe.Flush();

                    var rawBuf = new byte[4096];
                    var sbLine = new StringBuilder();
                    while (_running)
                    {
                        var n = pipe.Read(rawBuf, 0, rawBuf.Length);
                        if (n <= 0) break;
                        sbLine.Append(utf8.GetString(rawBuf, 0, n));
                        while (_running)
                        {
                            var content = sbLine.ToString();
                            var nl = content.IndexOf('\n');
                            if (nl < 0) break;
                            var line = content.Substring(0, nl).Trim();
                            sbLine.Remove(0, nl + 1);
                            if (String.IsNullOrEmpty(line)) continue;
                            var msg = json.DeserializeObject(line) as Dictionary<string, object>;
                            if (msg == null) continue;
                            object typeObj;
                            object textObj;
                            if (msg.TryGetValue("type", out typeObj) && Convert.ToString(typeObj) == "input" &&
                                msg.TryGetValue("text", out textObj) && textObj is string)
                            {
                                InjectNotchInput((string)textObj);
                            }
                        }
                    }
                }
            }
            catch
            {
                Thread.Sleep(1500);
            }
        }
    }
}
