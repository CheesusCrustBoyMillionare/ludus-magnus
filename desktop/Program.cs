// Gladiator: Debt of Blood desktop shell.
// A single exe that carries the game files inside it and serves them from memory
// to a WebView2 window. Saves live under %LOCALAPPDATA%\LudusMagnus.
// The browser is the WebView2 Runtime that Windows has; where it has none (a stripped-down Windows, Proton on the Steam Deck),
// it is Microsoft's Fixed Version runtime in the WebView2 folder beside the exe, which build.ps1 puts there: see Browser.
// Played from Steam (steam_api64.dll beside the exe, as it is in the Steam depot), it also speaks to Steam: see class Steam.
// Written for the C# 5 compiler that ships with Windows (.NET Framework 4.x).
using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle(Program.GameTitle)]
[assembly: AssemblyProduct(Program.GameTitle)]
[assembly: AssemblyVersion("0.1.0.0")]
[assembly: AssemblyInformationalVersion("0.1.0")]

static class Program
{
    internal const string GameTitle = "Gladiator: Debt of Blood";
    internal static string BaseDir;

    [STAThread]
    static void Main()
    {
        BaseDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "LudusMagnus");
        // The WebView2 assemblies are embedded in this exe; hand them to the loader on request.
        AppDomain.CurrentDomain.AssemblyResolve += Resolve;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            if (!Steam.Start()) return;      // Steam is starting the game itself: this copy closes
            Unpack();
            Run();
        }
        catch (Exception e)
        {
            MessageBox.Show(GameTitle + " could not start.\n\n" + e.Message, GameTitle, MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run()
    {
        Application.Run(new MainForm());
    }

    static Assembly Resolve(object sender, ResolveEventArgs args)
    {
        string name = "lib." + new AssemblyName(args.Name).Name + ".dll";
        using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        {
            if (s == null) return null;
            byte[] bytes = new byte[s.Length];
            s.Read(bytes, 0, bytes.Length);
            return Assembly.Load(bytes);
        }
    }

    // Writes the embedded native loader ("bin/...") under BaseDir. The game files stay inside the exe.
    static void Unpack()
    {
        Assembly asm = Assembly.GetExecutingAssembly();
        foreach (string res in asm.GetManifestResourceNames())
        {
            if (!res.StartsWith("bin/")) continue;
            string target = Path.Combine(BaseDir, res.Replace('/', Path.DirectorySeparatorChar));
            Directory.CreateDirectory(Path.GetDirectoryName(target));
            try
            {
                using (Stream s = asm.GetManifestResourceStream(res))
                using (FileStream f = new FileStream(target, FileMode.Create, FileAccess.Write))
                {
                    s.CopyTo(f);
                }
            }
            catch (IOException)
            {
                // Another copy of the game is running and has the file open; the existing copy will do.
                if (!File.Exists(target)) throw;
            }
        }
    }
}

class MainForm : Form
{
    readonly WebView2 web = new WebView2();

    static string Mime(string path)
    {
        string ext = Path.GetExtension(path).ToLowerInvariant();
        if (ext == ".html") return "text/html; charset=utf-8";
        if (ext == ".js") return "text/javascript; charset=utf-8";
        if (ext == ".css") return "text/css; charset=utf-8";
        if (ext == ".json") return "application/json";
        if (ext == ".png") return "image/png";
        if (ext == ".woff2") return "font/woff2";
        if (ext == ".mp3") return "audio/mpeg";
        return "application/octet-stream";
    }

    public MainForm()
    {
        Text = Program.GameTitle;
        BackColor = Color.FromArgb(23, 17, 15);
        StartPosition = FormStartPosition.CenterScreen;
        float scale;
        using (Graphics g = CreateGraphics()) scale = g.DpiX / 96f;
        Rectangle area = Screen.PrimaryScreen.WorkingArea;
        ClientSize = new Size(Math.Min((int)(1280 * scale), area.Width - 80), Math.Min((int)(820 * scale), area.Height - 80));
        MinimumSize = new Size((int)(820 * scale), (int)(560 * scale));
        try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch (Exception) { }

        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = BackColor;
        Controls.Add(web);
        Load += OnLoad;
    }

    async void OnLoad(object sender, EventArgs e)
    {
        try
        {
            CoreWebView2Environment.SetLoaderDllFolderPath(Path.Combine(Program.BaseDir, "bin"));
            // Saves (the page's localStorage) live in this folder.
            CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(Browser.Folder(), Path.Combine(Program.BaseDir, "data"), null);
            await web.EnsureCoreWebView2Async(env);
            CoreWebView2 core = web.CoreWebView2;
            // Every request for https://ludus.game/... is answered from the resources embedded in this exe.
            core.AddWebResourceRequestedFilter("https://ludus.game/*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += delegate(object s2, CoreWebView2WebResourceRequestedEventArgs args)
            {
                string path = Uri.UnescapeDataString(new Uri(args.Request.Uri).AbsolutePath).TrimStart('/');
                if (path.Length == 0) path = "index.html";
                MemoryStream body = null;
                using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("app/" + path))
                {
                    if (res != null) { body = new MemoryStream(); res.CopyTo(body); body.Position = 0; }
                }
                // The page is told what Steam says, and what mods there are, before any script of its own runs, afresh each time it is loaded.
                string told = body != null && path == "index.html" ? (Steam.On ? Steam.PageScript() : "") + Mods.PageScript() : "";
                if (told.Length > 0)
                {
                    string html = new StreamReader(body, Encoding.UTF8).ReadToEnd();
                    int at = html.IndexOf("<script");
                    if (at < 0) at = html.Length;
                    html = html.Substring(0, at) + "<script>" + told + "</script>\n" + html.Substring(at);
                    body = new MemoryStream(new UTF8Encoding(false).GetBytes(html));
                }
                args.Response = body == null
                    ? env.CreateWebResourceResponse(null, 404, "Not Found", "")
                    : env.CreateWebResourceResponse(body, 200, "OK", "Content-Type: " + Mime(path) + "\r\nCache-Control: no-store");
            };
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            // "Exit the game" in the menu asks the page to close itself: that closes the window.
            core.WindowCloseRequested += delegate(object s3, object a3) { Close(); };
            // What the page tells Steam: a campaign kept or thrown away, a deed done.
            core.WebMessageReceived += delegate(object s4, CoreWebView2WebMessageReceivedEventArgs a4)
            {
                string said;
                try { said = a4.TryGetWebMessageAsString(); } catch (ArgumentException) { return; }
                Steam.Heard(said);
            };
            if (Steam.On)
            {
                // Steam answers only when it is asked to: a few times a second.
                Timer pump = new Timer();
                pump.Interval = 100;
                pump.Tick += delegate(object s5, EventArgs a5) { Steam.Pump(); };
                pump.Start();
                FormClosed += delegate(object s6, FormClosedEventArgs a6) { pump.Stop(); Steam.Stop(); };
            }
            web.Source = new Uri("https://ludus.game/index.html");
        }
        catch (Exception ex)
        {
            MessageBox.Show(
                Program.GameTitle + " could not open its window. It needs the Microsoft Edge WebView2 Runtime: Windows 10 and 11 nearly always have it, " +
                "and the game carries its own copy in the WebView2 folder beside LudusMagnus.exe. If that folder is missing, verify the game's files in Steam.\n\n" + ex.Message,
                Program.GameTitle, MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }
}

// Which WebView2 Runtime the window runs on. The one Windows keeps up to date is used where there is one; otherwise the
// Fixed Version runtime that ships with the game in the WebView2 folder beside the exe. "--bundled-webview" on the command
// line asks for the game's own runtime even where Windows has one (tools/check-exe.js tries both).
static class Browser
{
    // The folder to hand to CoreWebView2Environment.CreateAsync: null for the runtime Windows has.
    internal static string Folder()
    {
        string own = Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "WebView2");
        if (!File.Exists(Path.Combine(own, "msedgewebview2.exe"))) return null;
        if (Array.IndexOf(Environment.GetCommandLineArgs(), "--bundled-webview") < 0)
        {
            try
            {
                if (!string.IsNullOrEmpty(CoreWebView2Environment.GetAvailableBrowserVersionString(null))) return null;
            }
            catch (WebView2RuntimeNotFoundException) { }
        }
        Open(own);
        return own;
    }

    // On Windows 10 the pages of a Fixed Version runtime (120 and later) are drawn by processes in an app container,
    // which may read the runtime's folder only if the folder says so: Microsoft's guide gives the folder read and
    // execute for "ALL APPLICATION PACKAGES" and "ALL RESTRICTED APPLICATION PACKAGES". Steam's library folders are
    // the player's to change, so the game says it itself, once. Where it cannot (or there are no such permissions,
    // as under Proton) it carries on.
    static void Open(string dir)
    {
        try
        {
            DirectorySecurity sec = Directory.GetAccessControl(dir);
            bool changed = false;
            foreach (string sid in new string[] { "S-1-15-2-1", "S-1-15-2-2" })
            {
                SecurityIdentifier who = new SecurityIdentifier(sid);
                bool has = false;
                foreach (FileSystemAccessRule rule in sec.GetAccessRules(true, true, typeof(SecurityIdentifier)))
                {
                    if (rule.IdentityReference.Equals(who) && rule.AccessControlType == AccessControlType.Allow
                        && (rule.FileSystemRights & FileSystemRights.ReadAndExecute) == FileSystemRights.ReadAndExecute
                        && (rule.InheritanceFlags & (InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit)) == (InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit))
                        has = true;
                }
                if (has) continue;
                sec.AddAccessRule(new FileSystemAccessRule(who, FileSystemRights.ReadAndExecute,
                    InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit, PropagationFlags.None, AccessControlType.Allow));
                changed = true;
            }
            if (changed) Directory.SetAccessControl(dir, sec);
        }
        catch (Exception) { }
    }
}

// Steam, when the game is played from it. Valve's steam_api64.dll is not inside the exe: it is beside it in the Steam
// depot, so the exe handed out anywhere else never speaks to Steam. With the dll there but Steam not running, the game
// not launched from Steam, or not owned, Start finds Steam off and the game is as it is elsewhere.
// The dll's plain C functions are called directly (steam_api_flat.h in the Steamworks SDK), so nothing else is needed.
static class Steam
{
    // The game's number on Steam (its App ID). While it is 0 the game is never sent back to be started by Steam; on a
    // developer's machine, steam_appid.txt beside the exe says the number instead (it is never put in the depot).
    static readonly uint AppId = 0;
    const string Dll = "steam_api64";
    const string UserVersion = "SteamUser023", StatsVersion = "STEAMUSERSTATS_INTERFACE_VERSION013";

    internal static bool On;
    static IntPtr stats = IntPtr.Zero;
    static string saveDir;      // this Steam account's campaigns, a file to a slot: the folder Steam Cloud keeps
    static bool fresh;          // the folder was not there: the campaigns the browser kept are brought into it, once
    static readonly Regex KeyOk = new Regex("^ludus-magnus-[a-z0-9-]+$"), IdOk = new Regex("^[A-Za-z0-9_]+$");

    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] [return: MarshalAs(UnmanagedType.I1)] static extern bool SteamAPI_RestartAppIfNecessary(uint appId);
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] static extern int SteamInternal_SteamAPI_Init(byte[] versions, IntPtr errMsg);
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] [return: MarshalAs(UnmanagedType.I1)] static extern bool SteamAPI_Init();
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] static extern void SteamAPI_RunCallbacks();
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] static extern void SteamAPI_Shutdown();
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] static extern int SteamAPI_GetHSteamUser();
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] static extern IntPtr SteamInternal_FindOrCreateUserInterface(int user, byte[] version);
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] static extern ulong SteamAPI_ISteamUser_GetSteamID(IntPtr self);
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] [return: MarshalAs(UnmanagedType.I1)] static extern bool SteamAPI_ISteamUserStats_SetAchievement(IntPtr self, byte[] name);
    [DllImport(Dll, CallingConvention = CallingConvention.Cdecl)] [return: MarshalAs(UnmanagedType.I1)] static extern bool SteamAPI_ISteamUserStats_StoreStats(IntPtr self);

    // A word as the dll reads it: UTF-8, ended with a zero.
    static byte[] Z(string s) { return Encoding.UTF8.GetBytes(s + "\0"); }

    // Called first thing. False when Steam is to start the game itself, and this copy is to close.
    internal static bool Start()
    {
        if (!File.Exists(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, Dll + ".dll"))) return true;
        try
        {
            if (AppId != 0 && SteamAPI_RestartAppIfNecessary(AppId)) return false;
            bool up;
            // (the versions of what is asked for, each ended with a zero and the list with another)
            try { up = SteamInternal_SteamAPI_Init(Z(UserVersion + "\0" + StatsVersion + "\0"), IntPtr.Zero) == 0; }
            catch (EntryPointNotFoundException) { up = SteamAPI_Init(); }      // (a dll older than SDK 1.59)
            if (!up) return true;
            int user = SteamAPI_GetHSteamUser();
            IntPtr who = SteamInternal_FindOrCreateUserInterface(user, Z(UserVersion));
            stats = SteamInternal_FindOrCreateUserInterface(user, Z(StatsVersion));
            if (who == IntPtr.Zero) { SteamAPI_Shutdown(); return true; }
            saveDir = Path.Combine(Path.Combine(Program.BaseDir, "saves"), SteamAPI_ISteamUser_GetSteamID(who).ToString());
            fresh = !Directory.Exists(saveDir);
            Directory.CreateDirectory(saveDir);
            On = true;
        }
        catch (DllNotFoundException) { }
        catch (EntryPointNotFoundException) { }
        catch (BadImageFormatException) { }
        return true;
    }

    internal static void Pump() { if (On) SteamAPI_RunCallbacks(); }
    internal static void Stop() { if (On) { On = false; SteamAPI_Shutdown(); } }

    // What the page is told before its own scripts: that Steam is on, and this account's campaigns (steam.js reads it).
    internal static string PageScript()
    {
        StringBuilder s = new StringBuilder("window.steamSaid = { on: true, fresh: ");
        s.Append(fresh ? "true" : "false").Append(", saves: {");
        fresh = false;      // (brought in once: a page loaded again finds them here)
        foreach (string f in Directory.GetFiles(saveDir, "*.json"))
        {
            string key = Path.GetFileNameWithoutExtension(f);
            if (!KeyOk.IsMatch(key)) continue;
            try { s.Append(Js(key)).Append(": ").Append(Js(File.ReadAllText(f, Encoding.UTF8))).Append(", "); }
            catch (IOException) { }
        }
        return s.Append("} };").ToString();
    }

    // A string as a script writes it, with nothing in it that could end the <script> it stands in.
    internal static string Js(string s)
    {
        StringBuilder b = new StringBuilder(s.Length + 16).Append('"');
        foreach (char c in s)
        {
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c < ' ' || c == '<' || c == '>' || c == '&' || c == '\u2028' || c == '\u2029') b.Append("\\u").Append(((int)c).ToString("x4"));
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }

    // A line from the page: what to do, then what to do it with (steam.js).
    //   keep <key> <text>   a campaign (or which one was last played) is kept: its file is written
    //   drop <key>          its file is thrown away
    //   deed <ids>          deeds done, each the Steam achievement of its id
    internal static void Heard(string said)
    {
        if (!On || said == null) return;
        int a = said.IndexOf('\n');
        if (a < 0) return;
        string verb = said.Substring(0, a), rest = said.Substring(a + 1);
        try
        {
            if (verb == "deed")
            {
                if (stats == IntPtr.Zero) return;
                foreach (string id in rest.Split(' ')) if (IdOk.IsMatch(id)) SteamAPI_ISteamUserStats_SetAchievement(stats, Z(id));
                SteamAPI_ISteamUserStats_StoreStats(stats);
            }
            else if (verb == "keep")
            {
                int b = rest.IndexOf('\n');
                if (b < 0 || !KeyOk.IsMatch(rest.Substring(0, b))) return;
                string file = Path.Combine(saveDir, rest.Substring(0, b) + ".json"), next = file + ".new";
                // (written whole beside it first, so that a game cut off halfway leaves the file as it was)
                File.WriteAllText(next, rest.Substring(b + 1), new UTF8Encoding(false));
                if (File.Exists(file)) File.Replace(next, file, null); else File.Move(next, file);
            }
            else if (verb == "drop")
            {
                if (KeyOk.IsMatch(rest)) File.Delete(Path.Combine(saveDir, rest + ".json"));
            }
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}

// Mods: folders of data (mod.json, gladiators.json, events.json, origins.json, and PNG pictures) in the mods folder beside
// the exe and in the one under BaseDir, which is made if it is not there. Each is written into the page before its
// scripts run (window.modsSaid), and js/mods.js reads them. Nothing of a mod is run, and nothing outside its folder is read.
static class Mods
{
    static readonly string[] Files = { "mod.json", "gladiators.json", "events.json", "origins.json" };
    const int Most = 64, PicsMost = 200, PicMax = 256 * 1024, TextMax = 1024 * 1024;

    internal static string PageScript()
    {
        string mine = Path.Combine(Program.BaseDir, "mods");
        try { Directory.CreateDirectory(mine); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        StringBuilder s = new StringBuilder();
        int n = 0;
        foreach (string root in new string[] { Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "mods"), mine })
        {
            string[] dirs;
            try { dirs = Directory.Exists(root) ? Directory.GetDirectories(root) : new string[0]; }
            catch (IOException) { continue; }
            catch (UnauthorizedAccessException) { continue; }
            Array.Sort(dirs, StringComparer.OrdinalIgnoreCase);
            foreach (string dir in dirs)
            {
                if (n >= Most || !File.Exists(Path.Combine(dir, "mod.json"))) continue;
                try
                {
                    StringBuilder m = new StringBuilder("{ dir: ").Append(Steam.Js(Path.GetFileName(dir))).Append(", files: { ");
                    foreach (string f in Files)
                    {
                        string p = Path.Combine(dir, f);
                        if (File.Exists(p) && new FileInfo(p).Length <= TextMax) m.Append(Steam.Js(f)).Append(": ").Append(Steam.Js(File.ReadAllText(p, Encoding.UTF8))).Append(", ");
                    }
                    m.Append("}, pics: { ");
                    int pics = 0;
                    foreach (string p in Directory.GetFiles(dir, "*.png", SearchOption.AllDirectories))
                    {
                        if (pics >= PicsMost) break;
                        if (new FileInfo(p).Length > PicMax) continue;      // (js/mods.js says the mod's picture is missing)
                        string rel = p.Substring(dir.Length).TrimStart('\\', '/').Replace('\\', '/');
                        m.Append(Steam.Js(rel)).Append(": ").Append(Steam.Js("data:image/png;base64," + Convert.ToBase64String(File.ReadAllBytes(p)))).Append(", ");
                        pics++;
                    }
                    s.Append(m.Append("} }, "));
                    n++;
                }
                catch (IOException) { }
                catch (UnauthorizedAccessException) { }
            }
        }
        return n == 0 ? "" : "window.modsSaid = [" + s.ToString() + "];";
    }
}
