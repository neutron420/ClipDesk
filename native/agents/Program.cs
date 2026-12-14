using System;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Threading;

// The CLI owns this short-lived process. On any connection failure the
// original permission prompt must continue in the agent.
internal static class AgentHook
{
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
                var bytes = utf8.GetBytes(args[1] + "\n" + input + "\n\0");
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
