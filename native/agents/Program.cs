using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// The CLI owns this short-lived process. On any connection failure the
// original permission prompt must continue in the agent.
internal static class AgentHook
{
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct PROCESSENTRY32W
    {
        public uint dwSize;
        public uint cntUsage;
        public uint th32ProcessID;
        public UIntPtr th32DefaultHeapID;
        public uint th32ModuleID;
        public uint cntThreads;
        public uint th32ParentProcessID;
        public int pcPriClassBase;
        public uint dwFlags;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        public string szExeFile;
    }

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern IntPtr CreateToolhelp32Snapshot(uint dwFlags, uint th32ProcessID);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool Process32FirstW(IntPtr hSnapshot, ref PROCESSENTRY32W lppe);

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool Process32NextW(IntPtr hSnapshot, ref PROCESSENTRY32W lppe);

    [DllImport("kernel32.dll", SetLastError = true)]
    private static extern bool CloseHandle(IntPtr hObject);

    private static string GetAncestors()
    {
        var snap = CreateToolhelp32Snapshot(0x00000002, 0);
        if (snap == new IntPtr(-1)) return "";
        try
        {
            var parents = new Dictionary<int, int>();
            var names = new Dictionary<int, string>();
            var pe = new PROCESSENTRY32W();
            pe.dwSize = (uint)Marshal.SizeOf(typeof(PROCESSENTRY32W));
            if (Process32FirstW(snap, ref pe))
            {
                do
                {
                    parents[(int)pe.th32ProcessID] = (int)pe.th32ParentProcessID;
                    names[(int)pe.th32ProcessID] = pe.szExeFile ?? "";
                } while (Process32NextW(snap, ref pe));
            }
            var chain = new List<string>();
            var seen = new HashSet<int>();
            int cur = Process.GetCurrentProcess().Id;
            for (int i = 0; i < 6; i++)
            {
                int ppid;
                if (!parents.TryGetValue(cur, out ppid) || ppid <= 0 || !seen.Add(ppid)) break;
                string exeName;
                names.TryGetValue(ppid, out exeName);
                chain.Add(ppid + ":" + (exeName ?? ""));
                cur = ppid;
            }
            return String.Join(",", chain.ToArray());
        }
        catch { return ""; }
        finally { CloseHandle(snap); }
    }

    static void Main(string[] args)
    {
        if (args.Length != 2) return;
        var utf8 = new UTF8Encoding(false);
        Console.InputEncoding = utf8;
        Console.OutputEncoding = utf8;
        using (var timeout = new Timer(_ => Environment.Exit(0), null, 305000, Timeout.Infinite))
        try
        {
            using (var pipe = new NamedPipeClientStream(".", args[0], PipeDirection.InOut))
            {
                pipe.Connect(250);
                var input = Console.In.ReadToEnd();
                if (input.Length > 4194304) return;
                var pty = Environment.GetEnvironmentVariable("CLIPDESK_PTY_ID");
                var ancestors = GetAncestors();
                var header = new StringBuilder();
                header.Append(args[1]).Append('\n');
                if (!String.IsNullOrEmpty(pty)) header.Append("pty:").Append(pty).Append('\n');
                if (!String.IsNullOrEmpty(ancestors)) header.Append("pids:").Append(ancestors).Append('\n');
                var bytes = utf8.GetBytes(header.ToString() + input + "\n\0");
                pipe.Write(bytes, 0, bytes.Length);
                pipe.Flush();
                using (var reader = new StreamReader(pipe, utf8))
                {
                    var answer = reader.ReadLine();
                    if (!String.IsNullOrEmpty(answer)) Console.WriteLine(answer);
                }
            }
        }
        catch (IOException) { }
        catch (TimeoutException) { }
        catch (UnauthorizedAccessException) { }
    }
}
