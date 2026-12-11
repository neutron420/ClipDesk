using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.WindowsRuntime;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Drawing = System.Drawing;
using Imaging = System.Drawing.Imaging;
using Windows.Foundation;
using Windows.Foundation.Metadata;
using Windows.Storage.Streams;
using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;

namespace Clipdesk.Notifications {
  internal static class Program {
    [DllImport("user32.dll")]
    private static extern bool PeekMessage(out MSG lpMsg, IntPtr hWnd, uint wMsgFilterMin, uint wMsgFilterMax, uint wRemoveMsg);
    [DllImport("user32.dll")]
    private static extern bool TranslateMessage(ref MSG lpMsg);
    [DllImport("user32.dll")]
    private static extern IntPtr DispatchMessage(ref MSG lpMsg);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
    private static extern void SHCreateItemFromParsingName(
      [MarshalAs(UnmanagedType.LPWStr)] string pszPath,
      IntPtr pbc,
      [MarshalAs(UnmanagedType.LPStruct)] Guid riid,
      [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv
    );
    [DllImport("gdi32.dll")]
    private static extern bool DeleteObject(IntPtr hObject);
    [DllImport("gdi32.dll")]
    private static extern int GetObject(IntPtr hgdiobj, int cbBuffer, out BITMAP lpvObject);
    [DllImport("gdi32.dll")]
    private static extern int GetBitmapBits(IntPtr hbmp, int cbBuffer, byte[] lpvBits);

    [ComImport]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    [System.Runtime.InteropServices.Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b")]
    private interface IShellItemImageFactory {
      [PreserveSig]
      int GetImage(SHELLSIZE size, int flags, out IntPtr phbm);
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct SHELLSIZE {
      public int cx;
      public int cy;
      public SHELLSIZE(int w, int h) { cx = w; cy = h; }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct BITMAP {
      public int bmType;
      public int bmWidth;
      public int bmHeight;
      public int bmWidthBytes;
      public short bmPlanes;
      public short bmBitsPixel;
      public IntPtr bmBits;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG {
      public IntPtr hwnd;
      public uint message;
      public IntPtr wParam;
      public IntPtr lParam;
      public uint time;
      public int x;
      public int y;
    }

    private sealed class NotifRecord {
      public string windowsId;
      public long createdAtMs;
      public string sourceAppId;
      public string sourceName;
      public string title;
      public string body;
    }

    private static readonly ConcurrentQueue<string> CmdQueue = new ConcurrentQueue<string>();
    private static int parentPid = 0;
    private static volatile bool syncPending = false;
    private static volatile bool watching = false;
    private static bool hasEventHook = false;
    private static long lastSyncUtcMs = 0;
    private static long lastSyncEndUtcMs = 0;
    private static string lastSyncPayload = null;
    private static UserNotificationListener listener = null;
    private static readonly Dictionary<string, string> IconCache = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

    private static void PumpMessages() {
      MSG msg;
      while (PeekMessage(out msg, IntPtr.Zero, 0, 0, 1)) {
        TranslateMessage(ref msg);
        DispatchMessage(ref msg);
      }
    }

    private static T AwaitWinRt<T>(IAsyncOperation<T> op) {
      Task<T> task = WindowsRuntimeSystemExtensions.AsTask(op);
      while (!task.IsCompleted) {
        PumpMessages();
        Thread.Sleep(15);
      }
      return task.GetAwaiter().GetResult();
    }

    private static void StartStdinReader() {
      Thread t = new Thread(() => {
        try {
          string line;
          while ((line = Console.In.ReadLine()) != null) {
            string trimmed = line.Trim();
            if (trimmed.Length > 0) CmdQueue.Enqueue(trimmed);
          }
        } catch {
          // Stdin closed: exit cleanly on next tick.
        }
        CmdQueue.Enqueue("QUIT");
      });
      t.IsBackground = true;
      t.Start();
    }

    private static bool ParentAlive() {
      if (parentPid <= 0) return true;
      try {
        Process p = Process.GetProcessById(parentPid);
        return !p.HasExited;
      } catch {
        return false;
      }
    }

    private static string JsonStr(string s) {
      if (s == null) return "null";
      StringBuilder sb = new StringBuilder(s.Length + 8);
      sb.Append('"');
      for (int i = 0; i < s.Length; i++) {
        char c = s[i];
        switch (c) {
          case '"': sb.Append("\\\""); break;
          case '\\': sb.Append("\\\\"); break;
          case '\b': sb.Append("\\b"); break;
          case '\f': sb.Append("\\f"); break;
          case '\n': sb.Append("\\n"); break;
          case '\r': sb.Append("\\r"); break;
          case '\t': sb.Append("\\t"); break;
          default:
            if (c < ' ') sb.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
            else sb.Append(c);
            break;
        }
      }
      sb.Append('"');
      return sb.ToString();
    }

    private static void EmitLine(string json) {
      Console.Out.WriteLine(json);
      Console.Out.Flush();
    }

    private static void EmitStatus(string access, string reason) {
      EmitLine("{\"event\":\"status\",\"access\":" + JsonStr(access) + ",\"reason\":" + JsonStr(reason ?? "") + "}");
    }

    private static void EmitIcon(string sourceAppId, string dataUrl) {
      EmitLine("{\"event\":\"icon\",\"sourceAppId\":" + JsonStr(sourceAppId) + ",\"sourceIcon\":" + JsonStr(dataUrl) + "}");
    }

    private static void EmitSync(List<NotifRecord> items, bool force) {
      StringBuilder sb = new StringBuilder();
      sb.Append("{\"event\":\"sync\",\"items\":[");
      for (int i = 0; i < items.Count; i++) {
        if (i > 0) sb.Append(',');
        NotifRecord r = items[i];
        sb.Append("{\"windowsId\":").Append(JsonStr(r.windowsId))
          .Append(",\"createdAtMs\":").Append(r.createdAtMs.ToString(CultureInfo.InvariantCulture))
          .Append(",\"sourceAppId\":").Append(JsonStr(r.sourceAppId))
          .Append(",\"sourceName\":").Append(JsonStr(r.sourceName))
          .Append(",\"title\":").Append(JsonStr(r.title))
          .Append(",\"body\":").Append(JsonStr(r.body))
          .Append('}');
      }
      sb.Append("]}");
      string payload = sb.ToString();
      if (!force && string.Equals(payload, lastSyncPayload, StringComparison.Ordinal)) {
        return;
      }
      lastSyncPayload = payload;
      EmitLine(payload);
    }

    private static string SafeAccessStatus(out string reason) {
      reason = "";
      try {
        if (!ApiInformation.IsTypePresent("Windows.UI.Notifications.Management.UserNotificationListener")) {
          reason = "api_not_present";
          return "Unavailable";
        }
        if (listener == null) listener = UserNotificationListener.Current;
        if (listener == null) {
          reason = "listener_null";
          return "Unavailable";
        }
        return listener.GetAccessStatus().ToString();
      } catch (Exception ex) {
        reason = ex.Message;
        return "Unavailable";
      }
    }

    private static void OnNotificationChanged(UserNotificationListener sender, UserNotificationChangedEventArgs args) {
      syncPending = true;
    }

    private static void AttachListener() {
      if (listener == null || watching) return;
      watching = true;
      if (!hasEventHook) {
        try {
          listener.NotificationChanged += OnNotificationChanged;
          hasEventHook = true;
        } catch (Exception ex) {
          hasEventHook = false;
          Console.Error.WriteLine("[AttachListener] event hook unavailable, polling fallback active: " + ex.Message);
        }
      }
    }

    private static void DetachListener() {
      if (listener == null || !watching) return;
      if (hasEventHook) {
        try {
          listener.NotificationChanged -= OnNotificationChanged;
        } catch {}
        hasEventHook = false;
      }
      watching = false;
      lastSyncPayload = null;
    }

    private static string SniffMimeType(byte[] bytes) {
      if (bytes.Length >= 4 && bytes[0] == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47) return "image/png";
      if (bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF) return "image/jpeg";
      if (bytes.Length >= 4 && bytes[0] == 0x00 && bytes[1] == 0x00 && bytes[2] == 0x01 && bytes[3] == 0x00) return "image/x-icon";
      return "image/png";
    }

    private static byte[] HBitmapToPngBytes(IntPtr hBmp) {
      BITMAP bm;
      GetObject(hBmp, Marshal.SizeOf(typeof(BITMAP)), out bm);
      if (bm.bmWidth <= 0 || bm.bmHeight <= 0 || bm.bmWidth > 256 || bm.bmHeight > 256) return null;

      if (bm.bmBitsPixel == 32) {
        int stride = bm.bmWidth * 4;
        byte[] raw = new byte[stride * bm.bmHeight];
        int copied = GetBitmapBits(hBmp, raw.Length, raw);
        if (copied <= 0) return null;
        bool hasAlpha = false;
        for (int i = 3; i < raw.Length; i += 4) {
          if (raw[i] != 0) { hasAlpha = true; break; }
        }
        if (!hasAlpha) {
          for (int i = 3; i < raw.Length; i += 4) raw[i] = 255;
        }
        using (Drawing.Bitmap bmp = new Drawing.Bitmap(bm.bmWidth, bm.bmHeight, Imaging.PixelFormat.Format32bppArgb)) {
          Imaging.BitmapData bd = bmp.LockBits(new Drawing.Rectangle(0, 0, bm.bmWidth, bm.bmHeight), Imaging.ImageLockMode.WriteOnly, Imaging.PixelFormat.Format32bppArgb);
          Marshal.Copy(raw, 0, bd.Scan0, raw.Length);
          bmp.UnlockBits(bd);
          using (MemoryStream ms = new MemoryStream()) {
            bmp.Save(ms, Imaging.ImageFormat.Png);
            return ms.ToArray();
          }
        }
      }

      using (Drawing.Image img = Drawing.Image.FromHbitmap(hBmp))
      using (MemoryStream ms = new MemoryStream()) {
        img.Save(ms, Imaging.ImageFormat.Png);
        return ms.ToArray();
      }
    }

    private static string TryExtractShellAppIcon(string sourceAppId) {
      Guid iid = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
      IShellItemImageFactory factory = null;
      try {
        SHCreateItemFromParsingName("shell:AppsFolder\\" + sourceAppId, IntPtr.Zero, iid, out factory);
        if (factory == null) return null;
        IntPtr hBmp = IntPtr.Zero;
        // SIIGBF_BIGGERSIZEOK (0x01) | SIIGBF_ICONONLY (0x04)
        int hr = factory.GetImage(new SHELLSIZE(64, 64), 0x05, out hBmp);
        if (hr != 0 || hBmp == IntPtr.Zero) {
          hr = factory.GetImage(new SHELLSIZE(64, 64), 0x01, out hBmp);
        }
        if (hr == 0 && hBmp != IntPtr.Zero) {
          try {
            byte[] bytes = HBitmapToPngBytes(hBmp);
            if (bytes != null && bytes.Length >= 350 && bytes.Length <= 65536) {
              return "data:image/png;base64," + Convert.ToBase64String(bytes);
            }
          } finally {
            DeleteObject(hBmp);
          }
        }
      } catch {
        // Not all AUMIDs exist in shell:AppsFolder.
      } finally {
        if (factory != null) {
          try { Marshal.ReleaseComObject(factory); } catch {}
        }
      }
      return null;
    }

    private static void TryExtractAndEmitIcon(UserNotification n, string sourceAppId) {
      if (string.IsNullOrEmpty(sourceAppId) || IconCache.ContainsKey(sourceAppId)) return;
      IconCache[sourceAppId] = "";
      try {
        if (n.AppInfo != null && n.AppInfo.DisplayInfo != null) {
          IRandomAccessStreamReference logo = n.AppInfo.DisplayInfo.GetLogo(new Size(64, 64));
          if (logo != null) {
            using (IRandomAccessStreamWithContentType stream = AwaitWinRt(logo.OpenReadAsync())) {
              if (stream != null && stream.Size >= 300 && stream.Size <= 65536UL) {
                uint size = (uint)stream.Size;
                using (DataReader reader = new DataReader(stream.GetInputStreamAt(0))) {
                  DataReaderLoadOperation loadOp = reader.LoadAsync(size);
                  Task<uint> loadTask = WindowsRuntimeSystemExtensions.AsTask(loadOp);
                  while (!loadTask.IsCompleted) {
                    PumpMessages();
                    Thread.Sleep(10);
                  }
                  uint loaded = loadTask.GetAwaiter().GetResult();
                  if (loaded >= 300) {
                    byte[] bytes = new byte[loaded];
                    reader.ReadBytes(bytes);
                    string mime = SniffMimeType(bytes);
                    string uwpUrl = "data:" + mime + ";base64," + Convert.ToBase64String(bytes);
                    IconCache[sourceAppId] = uwpUrl;
                    EmitIcon(sourceAppId, uwpUrl);
                    return;
                  }
                }
              }
            }
          }
        }
      } catch {}

      string shellUrl = TryExtractShellAppIcon(sourceAppId);
      if (!string.IsNullOrEmpty(shellUrl)) {
        IconCache[sourceAppId] = shellUrl;
        EmitIcon(sourceAppId, shellUrl);
      }
    }

    private static NotifRecord ExtractRecord(UserNotification n) {
      string id = n.Id.ToString(CultureInfo.InvariantCulture);
      long createdAtMs = 0;
      try { createdAtMs = n.CreationTime.ToUnixTimeMilliseconds(); } catch {}

      string sourceAppId = "";
      string sourceName = "";
      try {
        if (n.AppInfo != null) {
          sourceAppId = n.AppInfo.AppUserModelId ?? "";
          if (n.AppInfo.DisplayInfo != null) sourceName = n.AppInfo.DisplayInfo.DisplayName ?? "";
        }
      } catch {}

      if (string.IsNullOrWhiteSpace(sourceName)) {
        sourceName = string.IsNullOrWhiteSpace(sourceAppId) ? "Windows" : sourceAppId.Split('!')[0];
      }
      if (string.IsNullOrWhiteSpace(sourceAppId)) {
        sourceAppId = sourceName;
      }

      TryExtractAndEmitIcon(n, sourceAppId);

      string title = "";
      string body = "";
      try {
        if (n.Notification != null && n.Notification.Visual != null) {
          NotificationBinding binding = n.Notification.Visual.GetBinding(KnownNotificationBindings.ToastGeneric);
          if (binding == null) {
            IList<NotificationBinding> allBindings = n.Notification.Visual.Bindings;
            if (allBindings != null && allBindings.Count > 0) binding = allBindings[0];
          }
          if (binding != null) {
            IReadOnlyList<AdaptiveNotificationText> texts = binding.GetTextElements();
            if (texts != null && texts.Count > 0) {
              title = (texts[0].Text ?? "").Trim();
              if (texts.Count > 1) {
                List<string> rest = new List<string>();
                for (int j = 1; j < texts.Count; j++) {
                  string part = (texts[j].Text ?? "").Trim();
                  if (part.Length > 0) rest.Add(part);
                }
                body = string.Join("\n", rest);
              }
            }
          }
        }
      } catch {}

      return new NotifRecord {
        windowsId = id,
        createdAtMs = createdAtMs,
        sourceAppId = sourceAppId,
        sourceName = sourceName,
        title = title,
        body = body
      };
    }

    private static void RunSync(bool force) {
      lastSyncUtcMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
      string reason;
      string status = SafeAccessStatus(out reason);
      if (status != "Allowed") {
        DetachListener();
        EmitStatus(status, reason);
        return;
      }
      try {
        IReadOnlyList<UserNotification> raw = AwaitWinRt(listener.GetNotificationsAsync(NotificationKinds.Toast));
        List<NotifRecord> list = new List<NotifRecord>(raw.Count);
        for (int i = 0; i < raw.Count; i++) {
          try {
            NotifRecord rec = ExtractRecord(raw[i]);
            if (rec != null) list.Add(rec);
          } catch {
            // Skip malformed notifications while continuing to process valid ones.
          }
        }
        EmitSync(list, force);
      } catch (Exception ex) {
        EmitStatus("Unavailable", ex.Message);
      } finally {
        lastSyncEndUtcMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
      }
    }

    [STAThread]
    private static int Main(string[] args) {
      Console.OutputEncoding = Encoding.UTF8;
      if (args.Length > 0) int.TryParse(args[0], out parentPid);

      StartStdinReader();
      string initReason;
      string initStatus = SafeAccessStatus(out initReason);
      EmitStatus(initStatus, initReason);

      while (true) {
        if (!ParentAlive()) break;

        string cmd;
        while (CmdQueue.TryDequeue(out cmd)) {
          if (cmd == "QUIT") return 0;
          if (cmd == "STATUS") {
            string r;
            EmitStatus(SafeAccessStatus(out r), r);
          } else if (cmd == "REQUEST") {
            string r;
            string currentStatus = SafeAccessStatus(out r);
            if (currentStatus == "Unavailable") {
              EmitStatus(currentStatus, r);
            } else {
              try {
                UserNotificationListenerAccessStatus req = AwaitWinRt(listener.RequestAccessAsync());
                string reqStr = req.ToString();
                EmitStatus(reqStr, "");
                if (reqStr == "Allowed") {
                  AttachListener();
                  RunSync(true);
                } else {
                  DetachListener();
                }
              } catch (Exception ex) {
                EmitStatus("Unavailable", ex.Message);
              }
            }
          } else if (cmd == "WATCH") {
            string r;
            string s = SafeAccessStatus(out r);
            EmitStatus(s, r);
            if (s == "Allowed") {
              AttachListener();
              RunSync(true);
            } else {
              DetachListener();
            }
          } else if (cmd == "SYNC") {
            RunSync(true);
          } else if (cmd == "STOP") {
            DetachListener();
          }
        }

        long nowUtcMs = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        long pollIntervalMs = hasEventHook ? 5000L : 800L;
        if (watching && (syncPending || ((nowUtcMs - lastSyncUtcMs) >= pollIntervalMs && (nowUtcMs - lastSyncEndUtcMs) >= 250L))) {
          syncPending = false;
          RunSync(false);
        }

        PumpMessages();
        Thread.Sleep(40);
      }
      return 0;
    }
  }
}
