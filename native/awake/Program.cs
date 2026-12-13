using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

// A separate process owns the AC override. EOF on the Electron pipe also
// releases it when Electron crashes without running before-quit.
internal static class Program
{
    private static Guid buttons = new Guid("4f971e89-eebd-4455-a8de-9e59040e7347");
    private static Guid lid = new Guid("5ca83367-6e45-459f-a27b-476b1d01c936");

    [DllImport("powrprof.dll")]
    private static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr scheme);
    [DllImport("kernel32.dll")]
    private static extern IntPtr LocalFree(IntPtr memory);
    [DllImport("powrprof.dll")]
    private static extern uint PowerReadACValueIndex(IntPtr root, ref Guid plan, ref Guid group, ref Guid setting, out uint index);
    [DllImport("powrprof.dll")]
    private static extern uint PowerWriteACValueIndex(IntPtr root, ref Guid plan, ref Guid group, ref Guid setting, uint index);
    [DllImport("powrprof.dll")]
    private static extern uint PowerSetActiveScheme(IntPtr root, ref Guid plan);
    [DllImport("powrprof.dll")]
    private static extern byte GetPwrCapabilities([Out] byte[] capabilities);
    [DllImport("kernel32.dll")]
    private static extern bool GetSystemPowerStatus([Out] byte[] status);

    private static void Check(uint result)
    {
        if (result != 0) throw new IOException("Power API error " + result);
    }

    private static Guid ActivePlan()
    {
        IntPtr memory;
        Check(PowerGetActiveScheme(IntPtr.Zero, out memory));
        try { return (Guid)Marshal.PtrToStructure(memory, typeof(Guid)); }
        finally { LocalFree(memory); }
    }

    private static uint Read(Guid plan)
    {
        uint value;
        Check(PowerReadACValueIndex(IntPtr.Zero, ref plan, ref buttons, ref lid, out value));
        if (value > 3) throw new IOException("Unsupported lid action");
        return value;
    }

    private static void Write(Guid plan, uint value)
    {
        Check(PowerWriteACValueIndex(IntPtr.Zero, ref plan, ref buttons, ref lid, value));
        // A plan switch must never switch the user back to the old plan.
        if (ActivePlan() == plan) Check(PowerSetActiveScheme(IntPtr.Zero, ref plan));
        if (Read(plan) != value) throw new IOException("Lid setting was rejected");
    }

    private static bool OnAC()
    {
        var status = new byte[12];
        return GetSystemPowerStatus(status) && status[0] == 1;
    }

    private static void Restore(string journal)
    {
        if (!File.Exists(journal)) return;
        var saved = File.ReadAllLines(journal);
        var plan = Guid.Parse(saved[0]);
        uint original = uint.Parse(saved[1]);
        if (original < 1 || original > 3) throw new IOException("Invalid recovery state");
        // Respect manual changes made during a session.
        uint current = Read(plan);
        if (current == 0) Write(plan, original);
        else if (current == original && ActivePlan() == plan)
            Check(PowerSetActiveScheme(IntPtr.Zero, ref plan));
        File.Delete(journal);
    }

    private static bool HasLid()
    {
        var capabilities = new byte[256];
        // SYSTEM_POWER_CAPABILITIES starts with three BOOLEANs, including LidPresent.
        return GetPwrCapabilities(capabilities) != 0 && capabilities[2] != 0;
    }

    private static int Run(string journal, DateTime end)
    {
        if (!HasLid()) return 2;
        if (!OnAC()) return 3;
        var plan = ActivePlan();
        uint original = Read(plan);
        var stop = new ManualResetEvent(false);
        var reader = new Thread(() => {
            try { Console.ReadLine(); }
            catch (IOException) { }
            finally { stop.Set(); }
        });
        reader.IsBackground = true;
        reader.Start();
        if (original != 0)
        {
            using (var file = new FileStream(journal + ".tmp", FileMode.Create, FileAccess.Write))
            using (var writer = new StreamWriter(file))
            {
                writer.WriteLine(plan);
                writer.WriteLine(original);
                writer.Flush();
                file.Flush(true);
            }
            File.Move(journal + ".tmp", journal);
            if (ActivePlan() != plan || Read(plan) != original || !OnAC()) return 4;
            Write(plan, 0);
        }
        if (ActivePlan() != plan || !OnAC()) return 4;
        Console.WriteLine("ready");
        while (DateTime.UtcNow < end && !stop.WaitOne(1000))
        {
            if (!OnAC()) return 3;
            if (ActivePlan() != plan || Read(plan) != 0) return 4;
        }
        return 0;
    }

    private static int Main(string[] args)
    {
        try
        {
            if (args.Length == 1 && args[0] == "probe")
            {
                Console.WriteLine("Lid present " + HasLid() + ", AC lid action " + Read(ActivePlan()) + ", plugged in " + OnAC());
                return 0;
            }
            if (args.Length != 2) return 1;
            using (var lease = new Mutex(false, @"Local\Clipdesk.Awake.Lid"))
            {
                try { if (!lease.WaitOne(3000)) return 5; }
                catch (AbandonedMutexException) { }
                try
                {
                    Restore(args[0]);
                    if (args[1] == "recover") return 0;
                    var deadline = args[1] == "forever" ? DateTime.MaxValue :
                        new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(long.Parse(args[1]));
                    try { return Run(args[0], deadline); }
                    finally { Restore(args[0]); }
                }
                finally { lease.ReleaseMutex(); }
            }
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }
}
