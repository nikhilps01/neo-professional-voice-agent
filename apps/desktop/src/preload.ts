import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("neoDesktop", {
  isDesktop: true,
  getSystemInfo: () => ipcRenderer.invoke("neo:system-info"),
  openApplication: (app: "vscode" | "browser" | "calculator" | "explorer" | "notepad" | "terminal", targetPath?: string) =>
    ipcRenderer.invoke("neo:open-app", app, targetPath),
  openUrl: (url: string) => ipcRenderer.invoke("neo:open-url", url),
  searchYouTube: (query: string) => ipcRenderer.invoke("neo:youtube-search", query),
  analyseProject: () => ipcRenderer.invoke("neo:analyse-project"),
  searchProject: (query: string) => ipcRenderer.invoke("neo:search-project", query),
  readProjectFile: (relativePath: string) => ipcRenderer.invoke("neo:read-project-file", relativePath),
  applyPatch: (relativePath: string, content: string, confirmed: boolean) =>
    ipcRenderer.invoke("neo:apply-patch", { relativePath, content, confirmed }),
  getPatchHistory: () => ipcRenderer.invoke("neo:patch-history"),
  undoPatch: (historyId: string) => ipcRenderer.invoke("neo:undo-patch", historyId),
  captureScreen: () => ipcRenderer.invoke("neo:capture-screen"),
  selectFile: () => ipcRenderer.invoke("neo:select-file"),
  selectFolder: () => ipcRenderer.invoke("neo:select-folder"),
  getWorkspace: () => ipcRenderer.invoke("neo:get-workspace"),
  openWorkspaceInVSCode: () => ipcRenderer.invoke("neo:open-workspace-vscode"),
  previewWriteFile: (relativePath: string, content: string) =>
    ipcRenderer.invoke("neo:preview-write-file", { relativePath, content }),
  writeFile: (relativePath: string, content: string, confirmed: boolean) =>
    ipcRenderer.invoke("neo:write-file", { relativePath, content, confirmed }),
  notify: (title: string, body: string) => ipcRenderer.invoke("neo:notify", { title, body }),
  getAuditLog: () => ipcRenderer.invoke("neo:audit-log"),
  setWakeStatus: (status: string) => ipcRenderer.invoke("neo:wake-status", status),
  showWindow: () => ipcRenderer.invoke("neo:show-window")
});
