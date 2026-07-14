import { app, BrowserWindow, desktopCapturer, dialog, ipcMain, Menu, Notification, screen, shell, Tray } from "electron";
import path from "node:path";
import os from "node:os";
import fs from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import si from "systeminformation";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let wakeStatus = "off";
let selectedWorkspace: string | null = null;
const patchHistory: Array<{ id: string; relativePath: string; previousContent: string | null; newContent: string; createdAt: string }> = [];

const audit: Array<{ action: string; status: string; at: string; detail?: string }> = [];

function log(action: string, status: string, detail?: string) {
  audit.unshift({ action, status, detail, at: new Date().toISOString() });
  audit.splice(100);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: "#050816",
    title: "NEO OS",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const devUrl = process.env.NEO_WEB_URL || "http://localhost:5173";
  if (!app.isPackaged) void mainWindow.loadURL(devUrl);
  else void mainWindow.loadFile(path.join(__dirname, "../../web/dist/index.html"));

  mainWindow.on("close", (event) => {
    if (!(app as any).isQuitting) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
}

const allowedApps: Record<string, { win32: string; darwin: string; linux: string }> = {
  vscode: { win32: "code", darwin: "Visual Studio Code", linux: "code" },
  browser: { win32: "https://www.google.com", darwin: "https://www.google.com", linux: "https://www.google.com" },
  calculator: { win32: "calc.exe", darwin: "Calculator", linux: "gnome-calculator" },
  explorer: { win32: "explorer.exe", darwin: "Finder", linux: "xdg-open" },
  notepad: { win32: "notepad.exe", darwin: "TextEdit", linux: "gedit" },
  terminal: { win32: "wt.exe", darwin: "Terminal", linux: "gnome-terminal" }
};

function launchNative(command: string, args: string[] = []) {
  const child = spawn(command, args, { detached: true, stdio: "ignore", shell: false });
  child.unref();
}

async function launchApplication(name: string, targetPath?: string) {
  const target = allowedApps[name];
  if (!target) return { success: false, message: "Application is not allowlisted." };

  try {
    if (name === "browser") {
      await shell.openExternal(target[process.platform as keyof typeof target]);
    } else if (name === "explorer") {
      const folder = targetPath || selectedWorkspace || os.homedir();
      const error = await shell.openPath(folder);
      if (error) throw new Error(error);
    } else if (name === "vscode") {
      const folder = targetPath || selectedWorkspace;
      if (process.platform === "darwin") {
        launchNative("open", folder ? ["-a", "Visual Studio Code", folder] : ["-a", "Visual Studio Code"]);
      } else {
        launchNative("code", folder ? [folder] : []);
      }
    } else if (process.platform === "darwin") {
      launchNative("open", ["-a", target.darwin]);
    } else {
      launchNative(target[process.platform as "win32" | "linux"]);
    }

    log(`open-app:${name}`, "success", targetPath);
    return { success: true, message: `${name} launch requested.` };
  } catch (error) {
    log(`open-app:${name}`, "failed", String(error));
    return { success: false, message: `Could not open ${name}. Make sure it is installed and available in PATH.` };
  }
}

function resolveWorkspacePath(relativePath: string) {
  if (!selectedWorkspace) throw new Error("Select a project workspace first.");
  if (!relativePath || relativePath.length > 240) throw new Error("Invalid file path.");
  if (path.isAbsolute(relativePath)) throw new Error("Absolute paths are not allowed.");

  const normalized = path.normalize(relativePath).replace(/^([/\\])+/, "");
  const resolved = path.resolve(selectedWorkspace, normalized);
  const workspaceRoot = path.resolve(selectedWorkspace) + path.sep;

  if (resolved !== path.resolve(selectedWorkspace) && !resolved.startsWith(workspaceRoot)) {
    throw new Error("Path traversal outside the selected workspace is blocked.");
  }

  return resolved;
}

ipcMain.handle("neo:system-info", async () => {
  const [cpu, memory, battery, disks, network] = await Promise.all([
    si.currentLoad(), si.mem(), si.battery(), si.fsSize(), si.networkStats()
  ]);
  log("system-info", "success");
  return {
    platform: `${os.type()} ${os.release()}`,
    cpuLoad: Math.round(cpu.currentLoad),
    memoryUsed: Math.round((memory.active / memory.total) * 100),
    battery: battery.hasBattery ? battery.percent : null,
    diskUsed: disks[0] ? Math.round(disks[0].use) : null,
    network: network[0] ? { down: network[0].rx_sec, up: network[0].tx_sec } : null,
    workspace: selectedWorkspace
  };
});

ipcMain.handle("neo:open-app", async (_event, name: string, targetPath?: string) =>
  launchApplication(name, targetPath)
);

ipcMain.handle("neo:open-url", async (_event, rawUrl: string) => {
  try {
    const url = new URL(rawUrl);
    if (!["https:", "http:"].includes(url.protocol)) {
      return { success: false, message: "Only HTTP and HTTPS URLs are allowed." };
    }
    await shell.openExternal(url.toString());
    log("open-url", "success", url.hostname);
    return { success: true, message: `Opened ${url.hostname}.` };
  } catch {
    return { success: false, message: "Invalid URL." };
  }
});

ipcMain.handle("neo:youtube-search", async (_event, query: string) => {
  const safeQuery = String(query || "").trim().slice(0, 180);
  if (!safeQuery) return { success: false, message: "Tell me which song or video to search." };
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(safeQuery)}`;
  await shell.openExternal(url);
  log("youtube-search", "success", safeQuery);
  return {
    success: true,
    message: `YouTube search opened for “${safeQuery}”. Browser autoplay may require one click.`,
    url
  };
});



const ignoredDirectories = new Set([
  "node_modules", ".git", "dist", "build", ".next", "coverage", ".cache",
  ".idea", ".vscode", "vendor", "target", "out"
]);

const textExtensions = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".json", ".md", ".css", ".scss", ".html",
  ".py", ".java", ".cpp", ".c", ".h", ".hpp", ".sql", ".yml", ".yaml",
  ".env.example", ".txt", ".toml", ".xml"
]);

async function walkWorkspace(directory: string, depth = 0, limit = { count: 0 }): Promise<any[]> {
  if (depth > 6 || limit.count >= 2500) return [];
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const output: any[] = [];

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (limit.count >= 2500) break;
    if (ignoredDirectories.has(entry.name)) continue;

    const fullPath = path.join(directory, entry.name);
    const relativePath = path.relative(selectedWorkspace!, fullPath).replaceAll("\\", "/");

    if (entry.isDirectory()) {
      limit.count += 1;
      output.push({
        name: entry.name,
        path: relativePath,
        type: "directory",
        children: await walkWorkspace(fullPath, depth + 1, limit)
      });
    } else if (entry.isFile()) {
      const stat = await fs.stat(fullPath);
      limit.count += 1;
      output.push({
        name: entry.name,
        path: relativePath,
        type: "file",
        size: stat.size,
        extension: path.extname(entry.name).toLowerCase()
      });
    }
  }

  return output;
}

function flattenTree(nodes: any[]): any[] {
  const result: any[] = [];
  for (const node of nodes) {
    result.push(node);
    if (node.children) result.push(...flattenTree(node.children));
  }
  return result;
}

async function readJsonFile(filePath: string) {
  try {
    return JSON.parse(await fs.readFile(filePath, "utf-8"));
  } catch {
    return null;
  }
}

function detectStack(files: any[], packageJson: any) {
  const paths = new Set(files.map((file) => file.path.toLowerCase()));
  const deps = {
    ...(packageJson?.dependencies || {}),
    ...(packageJson?.devDependencies || {})
  };

  const stack = new Set<string>();
  if (deps.react || [...paths].some((p) => p.endsWith(".tsx") || p.endsWith(".jsx"))) stack.add("React");
  if (deps.next) stack.add("Next.js");
  if (deps.vite) stack.add("Vite");
  if (deps.express) stack.add("Express");
  if (deps.mongoose) stack.add("MongoDB / Mongoose");
  if (deps.prisma) stack.add("Prisma");
  if (deps.tailwindcss) stack.add("Tailwind CSS");
  if (deps.electron) stack.add("Electron");
  if (deps.typescript || [...paths].some((p) => p.endsWith(".ts") || p.endsWith(".tsx"))) stack.add("TypeScript");
  if ([...paths].some((p) => p.endsWith(".py"))) stack.add("Python");
  if ([...paths].some((p) => p.endsWith(".java"))) stack.add("Java");
  if ([...paths].some((p) => p.endsWith(".cpp") || p.endsWith(".hpp"))) stack.add("C++");
  if ([...paths].some((p) => p.endsWith(".sql"))) stack.add("SQL");
  if (paths.has("dockerfile") || paths.has("docker-compose.yml") || paths.has("docker-compose.yaml")) stack.add("Docker");
  return [...stack];
}

function scoreProject(files: any[], packageJson: any) {
  const paths = files.map((file) => file.path.toLowerCase());
  const has = (test: (p: string) => boolean) => paths.some(test);
  const scripts = packageJson?.scripts || {};

  let codeQuality = 55;
  if (has((p) => p.includes("eslint"))) codeQuality += 10;
  if (has((p) => p.includes("prettier"))) codeQuality += 5;
  if (has((p) => p.endsWith("tsconfig.json"))) codeQuality += 10;
  if (has((p) => p.includes("/components/") || p.startsWith("components/"))) codeQuality += 5;

  let security = 50;
  if (has((p) => p.endsWith(".env.example"))) security += 10;
  if (has((p) => p.includes("middleware") || p.includes("auth"))) security += 10;
  if (packageJson?.dependencies?.helmet) security += 10;
  if (packageJson?.dependencies?.zod) security += 10;
  if (has((p) => p.endsWith(".env") && !p.endsWith(".env.example"))) security -= 20;

  let testing = 20;
  if (scripts.test) testing += 25;
  if (has((p) => /(\.test\.|\.spec\.|__tests__)/.test(p))) testing += 35;
  if (packageJson?.devDependencies?.vitest || packageJson?.devDependencies?.jest) testing += 15;

  let deployment = 45;
  if (scripts.build) deployment += 15;
  if (scripts.start || scripts.preview) deployment += 10;
  if (has((p) => p === "dockerfile")) deployment += 15;
  if (has((p) => p.includes("vercel.json") || p.includes("render.yaml"))) deployment += 10;
  if (has((p) => p.endsWith(".env.example"))) deployment += 5;

  const clamp = (value: number) => Math.max(0, Math.min(100, value));
  codeQuality = clamp(codeQuality);
  security = clamp(security);
  testing = clamp(testing);
  deployment = clamp(deployment);
  const projectHealth = Math.round((codeQuality + security + testing + deployment) / 4);

  return { projectHealth, codeQuality, security, testing, deployment };
}

function missingFiles(files: any[], packageJson: any) {
  const paths = new Set(files.map((file) => file.path.toLowerCase()));
  const missing: Array<{ file: string; reason: string; priority: "low" | "medium" | "high" }> = [];
  if (!paths.has("readme.md")) missing.push({ file: "README.md", reason: "Project setup and usage are undocumented.", priority: "high" });
  if (!paths.has(".gitignore")) missing.push({ file: ".gitignore", reason: "Generated and secret files may be committed.", priority: "high" });
  if (!paths.has(".env.example")) missing.push({ file: ".env.example", reason: "Required environment variables are unclear.", priority: "medium" });
  if (packageJson && !packageJson.scripts?.build) missing.push({ file: "package.json build script", reason: "No standard production build command.", priority: "high" });
  if (packageJson && !packageJson.scripts?.test) missing.push({ file: "test setup", reason: "No automated test command was found.", priority: "medium" });
  if (!paths.has("license") && !paths.has("license.md")) missing.push({ file: "LICENSE", reason: "Repository usage rights are unspecified.", priority: "low" });
  return missing;
}

ipcMain.handle("neo:analyse-project", async () => {
  if (!selectedWorkspace) return { success: false, message: "Select a project workspace first." };

  try {
    const tree = await walkWorkspace(selectedWorkspace);
    const all = flattenTree(tree);
    const files = all.filter((entry) => entry.type === "file");
    const packageJsonPath = path.join(selectedWorkspace, "package.json");
    const packageJson = await readJsonFile(packageJsonPath);
    const stack = detectStack(files, packageJson);
    const scores = scoreProject(files, packageJson);
    const missing = missingFiles(files, packageJson);

    const extensionCounts: Record<string, number> = {};
    for (const file of files) {
      const key = file.extension || "no-extension";
      extensionCounts[key] = (extensionCounts[key] || 0) + 1;
    }

    const report = {
      name: path.basename(selectedWorkspace),
      root: selectedWorkspace,
      analysedAt: new Date().toISOString(),
      fileCount: files.length,
      directoryCount: all.filter((entry) => entry.type === "directory").length,
      totalBytes: files.reduce((sum, file) => sum + (file.size || 0), 0),
      stack,
      scores,
      scripts: packageJson?.scripts || {},
      dependencies: Object.keys(packageJson?.dependencies || {}),
      devDependencies: Object.keys(packageJson?.devDependencies || {}),
      extensionCounts,
      missingFiles: missing,
      tree
    };

    log("analyse-project", "success", `${report.name}: ${report.fileCount} files`);
    return { success: true, report };
  } catch (error) {
    log("analyse-project", "failed", String(error));
    return { success: false, message: error instanceof Error ? error.message : "Project analysis failed." };
  }
});

ipcMain.handle("neo:search-project", async (_event, query: string) => {
  if (!selectedWorkspace) return { success: false, message: "Select a project workspace first." };
  const term = String(query || "").trim().toLowerCase();
  if (!term) return { success: false, message: "Search query is required." };

  try {
    const tree = await walkWorkspace(selectedWorkspace);
    const files = flattenTree(tree).filter((entry) => entry.type === "file");
    const results: any[] = [];

    for (const file of files) {
      if (results.length >= 100) break;
      const fullPath = resolveWorkspacePath(file.path);
      const ext = path.extname(fullPath).toLowerCase();
      const isText = textExtensions.has(ext) || path.basename(fullPath) === ".env.example";
      if (!isText || file.size > 750_000) continue;

      const nameMatch = file.path.toLowerCase().includes(term);
      let contentMatches: Array<{ line: number; preview: string }> = [];

      try {
        const content = await fs.readFile(fullPath, "utf-8");
        contentMatches = content.split(/\r?\n/).flatMap((line, index) =>
          line.toLowerCase().includes(term)
            ? [{ line: index + 1, preview: line.trim().slice(0, 220) }]
            : []
        ).slice(0, 8);
      } catch {
        // Ignore unreadable files.
      }

      if (nameMatch || contentMatches.length) {
        results.push({ path: file.path, nameMatch, matches: contentMatches });
      }
    }

    log("search-project", "success", `${term}: ${results.length} files`);
    return { success: true, query: term, results };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Project search failed." };
  }
});

ipcMain.handle("neo:read-project-file", async (_event, relativePath: string) => {
  try {
    const target = resolveWorkspacePath(relativePath);
    const stat = await fs.stat(target);
    if (stat.size > 750_000) return { success: false, message: "File exceeds the 750 KB reading limit." };
    const content = await fs.readFile(target, "utf-8");
    return { success: true, relativePath, content, bytes: stat.size };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "File could not be read." };
  }
});

ipcMain.handle("neo:apply-patch", async (_event, input: { relativePath: string; content: string; confirmed: boolean }) => {
  if (!input.confirmed) return { success: false, message: "Explicit confirmation is required." };
  try {
    const target = resolveWorkspacePath(input.relativePath);
    let previousContent: string | null = null;
    try {
      previousContent = await fs.readFile(target, "utf-8");
    } catch {
      previousContent = null;
    }

    const content = String(input.content || "");
    if (content.length > 500_000) return { success: false, message: "Patch exceeds the 500 KB limit." };

    const historyEntry = {
      id: crypto.randomUUID(),
      relativePath: input.relativePath,
      previousContent,
      newContent: content,
      createdAt: new Date().toISOString()
    };

    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, "utf-8");
    const verifiedContent = await fs.readFile(target, "utf-8");
    if (verifiedContent !== content) throw new Error("Post-write verification failed.");

    patchHistory.unshift(historyEntry);
    patchHistory.splice(25);
    log("apply-patch", "success", input.relativePath);

    return {
      success: true,
      historyId: historyEntry.id,
      relativePath: input.relativePath,
      operation: previousContent === null ? "create" : "overwrite",
      verified: true,
      message: "Patch applied and verified."
    };
  } catch (error) {
    log("apply-patch", "failed", String(error));
    return { success: false, message: error instanceof Error ? error.message : "Patch failed." };
  }
});

ipcMain.handle("neo:patch-history", () => ({
  success: true,
  history: patchHistory.map(({ id, relativePath, createdAt, previousContent }) => ({
    id,
    relativePath,
    createdAt,
    operation: previousContent === null ? "create" : "overwrite"
  }))
}));

ipcMain.handle("neo:undo-patch", async (_event, historyId: string) => {
  const index = patchHistory.findIndex((entry) => entry.id === historyId);
  if (index < 0) return { success: false, message: "Patch history entry was not found." };

  const entry = patchHistory[index];
  try {
    const target = resolveWorkspacePath(entry.relativePath);
    if (entry.previousContent === null) {
      await fs.rm(target, { force: true });
    } else {
      await fs.writeFile(target, entry.previousContent, "utf-8");
    }
    patchHistory.splice(index, 1);
    log("undo-patch", "success", entry.relativePath);
    return { success: true, relativePath: entry.relativePath, message: "Previous file state restored." };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Undo failed." };
  }
});

ipcMain.handle("neo:capture-screen", async () => {
  try {
    const display = screen.getPrimaryDisplay();
    const scale = display.scaleFactor || 1;
    const width = Math.min(Math.round(display.size.width * scale), 2560);
    const height = Math.min(Math.round(display.size.height * scale), 1440);
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width, height },
      fetchWindowIcons: false
    });
    const source = sources[0];
    if (!source || source.thumbnail.isEmpty()) {
      return { success: false, message: "No screen source was available." };
    }
    const dataUrl = source.thumbnail.toDataURL();
    log("capture-screen", "success", `${width}x${height}`);
    return {
      success: true,
      imageDataUrl: dataUrl,
      sourceName: source.name,
      capturedAt: new Date().toISOString()
    };
  } catch (error) {
    log("capture-screen", "failed", String(error));
    return { success: false, message: "Screen capture failed or permission was denied." };
  }
});

ipcMain.handle("neo:select-file", async () => {
  const result = await dialog.showOpenDialog({ properties: ["openFile"] });
  if (result.canceled || !result.filePaths[0]) return { success: false, canceled: true };
  log("select-file", "success", result.filePaths[0]);
  return { success: true, path: result.filePaths[0], name: path.basename(result.filePaths[0]) };
});

ipcMain.handle("neo:select-folder", async () => {
  const result = await dialog.showOpenDialog({ properties: ["openDirectory", "createDirectory"] });
  if (result.canceled || !result.filePaths[0]) return { success: false, canceled: true };
  selectedWorkspace = result.filePaths[0];
  log("select-workspace", "success", selectedWorkspace);
  return { success: true, path: selectedWorkspace, name: path.basename(selectedWorkspace) };
});

ipcMain.handle("neo:get-workspace", () => ({
  success: Boolean(selectedWorkspace),
  path: selectedWorkspace,
  name: selectedWorkspace ? path.basename(selectedWorkspace) : null
}));

ipcMain.handle("neo:preview-write-file", async (_event, input: { relativePath: string; content: string; mode?: "create" | "overwrite" }) => {
  try {
    const target = resolveWorkspacePath(input.relativePath);
    let exists = true;
    let previous = "";
    try {
      await fs.access(target, fsConstants.F_OK);
      previous = await fs.readFile(target, "utf-8");
    } catch {
      exists = false;
    }

    return {
      success: true,
      requiresConfirmation: true,
      target,
      relativePath: input.relativePath,
      exists,
      operation: exists ? "overwrite" : "create",
      previousPreview: previous.slice(0, 1500),
      newPreview: String(input.content || "").slice(0, 1500),
      bytes: Buffer.byteLength(String(input.content || ""), "utf-8")
    };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : "Could not prepare file preview." };
  }
});

ipcMain.handle("neo:write-file", async (_event, input: { relativePath: string; content: string; confirmed: boolean }) => {
  if (!input.confirmed) return { success: false, message: "Explicit confirmation is required." };

  try {
    const target = resolveWorkspacePath(input.relativePath);
    const content = String(input.content || "");
    if (content.length > 500_000) return { success: false, message: "File content exceeds the 500 KB limit." };

    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, content, "utf-8");
    const verification = await fs.readFile(target, "utf-8");
    const verified = verification === content;

    log("write-file", verified ? "success" : "failed", target);
    return {
      success: verified,
      path: target,
      relativePath: input.relativePath,
      bytes: Buffer.byteLength(content, "utf-8"),
      verified,
      message: verified ? "File was written and verified." : "File verification failed."
    };
  } catch (error) {
    log("write-file", "failed", String(error));
    return { success: false, message: error instanceof Error ? error.message : "File write failed." };
  }
});

ipcMain.handle("neo:open-workspace-vscode", async () => {
  if (!selectedWorkspace) return { success: false, message: "Select a project workspace first." };
  return launchApplication("vscode", selectedWorkspace);
});

ipcMain.handle("neo:notify", (_event, input: { title: string; body: string }) => {
  if (!Notification.isSupported()) return { success: false, message: "Notifications are unsupported." };
  new Notification({ title: input.title.slice(0, 80), body: input.body.slice(0, 240) }).show();
  log("notification", "success", input.title);
  return { success: true };
});

ipcMain.handle("neo:audit-log", () => audit);
ipcMain.handle("neo:show-window", () => {
  mainWindow?.show();
  mainWindow?.focus();
  return { success: true };
});

ipcMain.handle("neo:wake-status", (_event, status: string) => {
  wakeStatus = ["off", "starting", "armed", "detected", "error"].includes(status) ? status : "error";
  tray?.setToolTip(`NEO OS · Wake ${wakeStatus}`);
  log("wake-status", "success", wakeStatus);
  return { success: true, status: wakeStatus };
});

app.whenReady().then(() => {
  createWindow();
  tray = new Tray(process.execPath);
  tray.setToolTip("NEO OS");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open NEO", click: () => { mainWindow?.show(); mainWindow?.focus(); } },
    { label: "Wake listener runs while NEO window is active", enabled: false },
    { label: "Open selected workspace", click: () => { if (selectedWorkspace) void shell.openPath(selectedWorkspace); } },
    { type: "separator" },
    { label: "Quit", click: () => { (app as any).isQuitting = true; app.quit(); } }
  ]));
  tray.on("double-click", () => mainWindow?.show());
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
