export {};

declare global {
  interface Window {
    neoDesktop?: {
      isDesktop: boolean;
      getSystemInfo(): Promise<any>;
      openApplication(
        app: "vscode" | "browser" | "calculator" | "explorer" | "notepad" | "terminal",
        targetPath?: string
      ): Promise<{ success: boolean; message: string }>;
      openUrl(url: string): Promise<{ success: boolean; message: string }>;
      searchYouTube(query: string): Promise<{ success: boolean; message: string; url?: string }>;
      analyseProject(): Promise<any>;
      searchProject(query: string): Promise<any>;
      readProjectFile(relativePath: string): Promise<any>;
      applyPatch(relativePath: string, content: string, confirmed: boolean): Promise<any>;
      getPatchHistory(): Promise<any>;
      undoPatch(historyId: string): Promise<any>;
      captureScreen(): Promise<{ success: boolean; imageDataUrl?: string; sourceName?: string; capturedAt?: string; message?: string }>;
      selectFile(): Promise<any>;
      selectFolder(): Promise<any>;
      getWorkspace(): Promise<{ success: boolean; path: string | null; name: string | null }>;
      openWorkspaceInVSCode(): Promise<{ success: boolean; message: string }>;
      previewWriteFile(relativePath: string, content: string): Promise<any>;
      writeFile(relativePath: string, content: string, confirmed: boolean): Promise<any>;
      notify(title: string, body: string): Promise<any>;
      getAuditLog(): Promise<any[]>;
      setWakeStatus?(status: string): Promise<any>;
      showWindow?(): Promise<any>;
    };
  }
}
