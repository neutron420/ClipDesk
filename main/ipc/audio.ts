/**
 * Master volume, mute, active audio output devices, and screen brightness.
 *
 * Uses one persistent PowerShell process with COM interop (IAudioEndpointVolume,
 * IMMDeviceEnumerator, IPolicyConfig) and WMI brightness so reading hardware
 * key changes and sending updates takes <1ms with zero extra native modules.
 */
import { BrowserWindow, ipcMain } from 'electron'
import { type ChildProcess, spawn } from 'child_process'

export interface AudioDevice {
  id: string
  name: string
  isDefault: boolean
}

export interface HudState {
  volume: number
  muted: boolean
  brightness: number | null
  devices: AudioDevice[]
  activeDevice: AudioDevice | null
}

let state: HudState = {
  volume: 50,
  muted: false,
  brightness: null,
  devices: [],
  activeDevice: null,
}

let worker: ChildProcess | null = null

const PS_SCRIPT = (parentPid: number) => `
$code = @"
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;

[StructLayout(LayoutKind.Sequential)]
public struct PROPERTYKEY { public Guid fmtid; public uint pid; }

[StructLayout(LayoutKind.Sequential)]
public struct PROPVARIANT {
  public ushort vt; public ushort r1, r2, r3;
  public IntPtr p1; public IntPtr p2;
}

[Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPropertyStore {
  int GetCount(out uint cProps);
  int GetAt(uint iProp, out PROPERTYKEY pkey);
  int GetValue(ref PROPERTYKEY key, out PROPVARIANT pv);
}

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
  int f0(); int f1(); int f2(); int f3();
  int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
  int f5();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int f7(); int f8(); int f9();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
  int GetMute(out bool pbMute);
}

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
  int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
  int OpenPropertyStore(int stgmAccess, out IPropertyStore ppProperties);
  int GetId([MarshalAs(UnmanagedType.LPWStr)] out string ppstrId);
}

[Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceCollection {
  int GetCount(out uint pcDevices);
  int Item(uint nDevice, out IMMDevice ppDevice);
}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
  int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IMMDeviceCollection ppDevices);
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
public class MMDeviceEnumerator {}

[ComImport, Guid("870af99c-171d-4f9e-af0d-e63df40c2bc9")]
public class PolicyConfigClient {}

[ComImport, Guid("294935CE-F637-4E7C-A41B-AB255460B862")]
public class PolicyConfigVistaClient {}

[Guid("f8679f50-850a-41cf-9c72-430f290290c8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPolicyConfig {
  int f0(); int f1(); int f2(); int f3(); int f4(); int f5(); int f6(); int f7(); int f8(); int f9();
  int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string wszDeviceId, int role);
}

[Guid("568b9108-44bf-40b4-9006-86afe5b5a620"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IPolicyConfigVista {
  int f0(); int f1(); int f2(); int f3(); int f4(); int f5(); int f6(); int f7(); int f8(); int f9();
  int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string wszDeviceId, int role);
}

public class AudioHudBridge {
  [DllImport("ole32.dll")] static extern int PropVariantClear(ref PROPVARIANT pvar);
  static readonly object LockObj = new object();
  static readonly ConcurrentQueue<string> CmdQueue = new ConcurrentQueue<string>();
  static bool readerStarted = false;
  static bool brightnessChecked = false;
  static bool brightnessSupported = false;
  static string cachedDevices = "";
  static int tick = 0;

  public static void StartReader() {
    if (readerStarted) return;
    readerStarted = true;
    var t = new System.Threading.Thread(() => {
      try {
        string line;
        while ((line = Console.In.ReadLine()) != null) {
          CmdQueue.Enqueue(line);
        }
      } catch {}
    });
    t.IsBackground = true;
    t.Start();
  }

  public static string NextCommand() {
    string line;
    return CmdQueue.TryDequeue(out line) ? line : null;
  }

  static string Escape(string s) {
    if (string.IsNullOrEmpty(s)) return "";
    return s.Replace("\\\\", "\\\\\\\\").Replace("\\t", " ").Replace("\\r", " ").Replace("\\n", " ").Replace("|", "/").Replace(";", ",");
  }

  public static int ReadBrightness() {
    if (brightnessChecked && !brightnessSupported) return -1;
    try {
      var searcher = new ManagementObjectSearcher("root\\\\wmi", "SELECT CurrentBrightness FROM WmiMonitorBrightness");
      foreach (ManagementObject obj in searcher.Get()) {
        brightnessChecked = true;
        brightnessSupported = true;
        return Convert.ToInt32(obj["CurrentBrightness"]);
      }
      brightnessChecked = true;
      brightnessSupported = false;
    } catch {
      brightnessChecked = true;
      brightnessSupported = false;
    }
    return -1;
  }

  public static void SetBrightness(int level) {
    try {
      int clamped = Math.Max(0, Math.Min(100, level));
      var searcher = new ManagementObjectSearcher("root\\\\wmi", "SELECT * FROM WmiMonitorBrightnessMethods");
      foreach (ManagementObject obj in searcher.Get()) {
        obj.InvokeMethod("WmiSetBrightness", new object[] { (uint)1, (byte)clamped });
        brightnessChecked = true;
        brightnessSupported = true;
      }
    } catch {}
  }

  static string ReadDevices(IMMDeviceEnumerator en, string defId) {
    var list = new List<string>();
    IMMDeviceCollection col = null;
    try {
      if (en.EnumAudioEndpoints(0, 1, out col) == 0 && col != null) {
        uint cnt; col.GetCount(out cnt);
        var pk = new PROPERTYKEY { fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"), pid = 14 };
        for (uint i = 0; i < cnt; i++) {
          IMMDevice d = null; IPropertyStore ps = null;
          try {
            col.Item(i, out d);
            string id; d.GetId(out id);
            d.OpenPropertyStore(0, out ps);
            PROPVARIANT pv; ps.GetValue(ref pk, out pv);
            string name = pv.vt == 31 ? Marshal.PtrToStringUni(pv.p1) : "Audio Output";
            PropVariantClear(ref pv);
            list.Add(Escape(id) + "|" + Escape(name) + "|" + (id == defId ? "1" : "0"));
          } catch {} finally {
            if (ps != null) Marshal.ReleaseComObject(ps);
            if (d != null) Marshal.ReleaseComObject(d);
          }
        }
      }
    } catch {} finally {
      if (col != null) Marshal.ReleaseComObject(col);
    }
    return string.Join(";", list);
  }

  public static string Snapshot(bool refreshDevices) {
    lock (LockObj) {
      int vol = 0;
      bool mute = false;
      string defId = "";
      IMMDeviceEnumerator en = null;
      IMMDevice dev = null;
      object obj = null;
      try {
        en = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
        if (en.GetDefaultAudioEndpoint(0, 1, out dev) == 0 && dev != null) {
          dev.GetId(out defId);
          Guid iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
          if (dev.Activate(ref iid, 23, IntPtr.Zero, out obj) == 0 && obj != null) {
            var ep = (IAudioEndpointVolume)obj;
            float lvl; ep.GetMasterVolumeLevelScalar(out lvl);
            ep.GetMute(out mute);
            vol = (int)Math.Round(Math.Max(0f, Math.Min(1f, lvl)) * 100f);
          }
        }
        if (refreshDevices || tick % 10 == 0 || string.IsNullOrEmpty(cachedDevices)) {
          cachedDevices = ReadDevices(en, defId);
        }
        tick++;
      } catch {} finally {
        if (obj != null) Marshal.ReleaseComObject(obj);
        if (dev != null) Marshal.ReleaseComObject(dev);
        if (en != null) Marshal.ReleaseComObject(en);
      }
      int bri = ReadBrightness();
      return vol + "\\t" + (mute ? "1" : "0") + "\\t" + bri + "\\t" + cachedDevices;
    }
  }

  public static void SetVolume(int level) {
    lock (LockObj) {
      IMMDeviceEnumerator en = null; IMMDevice dev = null; object obj = null;
      try {
        en = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
        if (en.GetDefaultAudioEndpoint(0, 1, out dev) == 0 && dev != null) {
          Guid iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
          if (dev.Activate(ref iid, 23, IntPtr.Zero, out obj) == 0 && obj != null) {
            var ep = (IAudioEndpointVolume)obj;
            Guid g = Guid.Empty;
            float scalar = Math.Max(0f, Math.Min(1f, level / 100f));
            ep.SetMasterVolumeLevelScalar(scalar, ref g);
            if (scalar > 0f) ep.SetMute(false, ref g);
          }
        }
      } catch {} finally {
        if (obj != null) Marshal.ReleaseComObject(obj);
        if (dev != null) Marshal.ReleaseComObject(dev);
        if (en != null) Marshal.ReleaseComObject(en);
      }
    }
  }

  public static void SetMute(bool mute) {
    lock (LockObj) {
      IMMDeviceEnumerator en = null; IMMDevice dev = null; object obj = null;
      try {
        en = (IMMDeviceEnumerator)(new MMDeviceEnumerator());
        if (en.GetDefaultAudioEndpoint(0, 1, out dev) == 0 && dev != null) {
          Guid iid = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
          if (dev.Activate(ref iid, 23, IntPtr.Zero, out obj) == 0 && obj != null) {
            var ep = (IAudioEndpointVolume)obj;
            Guid g = Guid.Empty;
            ep.SetMute(mute, ref g);
          }
        }
      } catch {} finally {
        if (obj != null) Marshal.ReleaseComObject(obj);
        if (dev != null) Marshal.ReleaseComObject(dev);
        if (en != null) Marshal.ReleaseComObject(en);
      }
    }
  }

  public static void SetOutput(string deviceId) {
    lock (LockObj) {
      bool ok = false;
      try {
        var pc = (IPolicyConfig)(new PolicyConfigClient());
        int hr0 = pc.SetDefaultEndpoint(deviceId, 0);
        int hr1 = pc.SetDefaultEndpoint(deviceId, 1);
        int hr2 = pc.SetDefaultEndpoint(deviceId, 2);
        Marshal.ReleaseComObject(pc);
        ok = (hr0 == 0 || hr1 == 0 || hr2 == 0);
      } catch {}
      if (!ok) {
        try {
          var pcv = (IPolicyConfigVista)(new PolicyConfigVistaClient());
          pcv.SetDefaultEndpoint(deviceId, 0);
          pcv.SetDefaultEndpoint(deviceId, 1);
          pcv.SetDefaultEndpoint(deviceId, 2);
          Marshal.ReleaseComObject(pcv);
        } catch {}
      }
    }
  }
}
"@
Add-Type -ReferencedAssemblies System.Management -TypeDefinition $code -ErrorAction SilentlyContinue

[AudioHudBridge]::StartReader()

$last = ""
while ($true) {
  if (-not (Get-Process -Id ${parentPid} -ErrorAction SilentlyContinue)) { exit }
  $didCmd = $false
  $refreshDevices = $false
  $lastVol = $null
  $lastBri = $null
  while (($cmdLine = [AudioHudBridge]::NextCommand()) -ne $null) {
    $didCmd = $true
    $parts = $cmdLine.Split(' ', 2)
    $cmd = $parts[0]
    $arg = if ($parts.Length -gt 1) { $parts[1] } else { "" }
    switch ($cmd) {
      "VOL" { $lastVol = [int]$arg }
      "MUTE" { $lastVol = $null; [AudioHudBridge]::SetMute($arg -eq "1") }
      "DEV" { [AudioHudBridge]::SetOutput($arg); $refreshDevices = $true }
      "BRI" { $lastBri = [int]$arg }
      "REFRESH" { $refreshDevices = $true }
    }
  }
  if ($null -ne $lastVol) { [AudioHudBridge]::SetVolume($lastVol) }
  if ($null -ne $lastBri) { [AudioHudBridge]::SetBrightness($lastBri) }
  $now = [AudioHudBridge]::Snapshot($refreshDevices)
  if ($didCmd -or $now -ne $last) {
    [Console]::Out.WriteLine($now)
    [Console]::Out.Flush()
    $last = $now
  }
  Start-Sleep -Milliseconds 100
}
`

const parseSnapshot = (line: string): HudState | null => {
  const parts = line.split('\t')
  if (parts.length < 4) return null
  const [volStr, muteStr, briStr, devsStr] = parts
  const volume = Math.min(100, Math.max(0, Number(volStr) || 0))
  const muted = muteStr === '1'
  const rawBri = Number(briStr)
  const brightness = Number.isFinite(rawBri) && rawBri >= 0 ? Math.min(100, rawBri) : null
  const devices: AudioDevice[] = devsStr
    ? devsStr
        .split(';')
        .filter(Boolean)
        .map((row) => {
          const [id = '', name = '', def = '0'] = row.split('|')
          return { id, name: name || 'Audio Output', isDefault: def === '1' }
        })
        .filter((d) => d.id)
    : []
  const activeDevice = devices.find((d) => d.isDefault) ?? devices[0] ?? null
  return { volume, muted, brightness, devices, activeDevice }
}

const startWorker = () => {
  if (worker) return
  worker = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_SCRIPT(process.pid)], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
  })

  let buffer = ''
  worker.stdout?.on('data', (chunk: Buffer) => {
    buffer += chunk.toString()
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const next = parseSnapshot(line.trimEnd())
      if (!next) continue
      const changed =
        next.volume !== state.volume ||
        next.muted !== state.muted ||
        next.brightness !== state.brightness ||
        JSON.stringify(next.devices) !== JSON.stringify(state.devices)
      state = next
      if (changed) {
        for (const win of BrowserWindow.getAllWindows()) {
          win.webContents.send('hud:state', state)
        }
      }
    }
  })

  worker.on('exit', () => {
    worker = null
  })
}

const sendCommand = (cmd: string) => {
  startWorker()
  worker?.stdin?.write(`${cmd}\n`)
}

export function registerAudioIpc() {
  startWorker()

  ipcMain.handle('audio:get', () => {
    sendCommand('REFRESH')
    return state
  })

  ipcMain.handle('audio:set-volume', (_event, level: unknown) => {
    const val = Math.min(100, Math.max(0, Math.round(Number(level) || 0)))
    sendCommand(`VOL ${val}`)
  })

  ipcMain.handle('audio:toggle-mute', (_event, muted?: unknown) => {
    const next = typeof muted === 'boolean' ? muted : !state.muted
    sendCommand(`MUTE ${next ? 1 : 0}`)
  })

  ipcMain.handle('audio:set-output', (_event, deviceId: unknown) => {
    if (typeof deviceId !== 'string') return false
    const allowed = state.devices.some((d) => d.id === deviceId)
    if (!allowed) return false
    sendCommand(`DEV ${deviceId}`)
    return true
  })

  ipcMain.handle('audio:set-brightness', (_event, level: unknown) => {
    const val = Math.min(100, Math.max(0, Math.round(Number(level) || 0)))
    sendCommand(`BRI ${val}`)
  })
}

export function stopAudioIpc() {
  worker?.kill()
  worker = null
}
