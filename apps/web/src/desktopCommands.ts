export type DesktopCommandResult = {
  handled: boolean;
  reply?: string;
  requiresConfirmation?: boolean;
  confirmation?: {
    title: string;
    description: string;
    execute: () => Promise<DesktopCommandResult>;
  };
};

const appAliases: Array<{ pattern: RegExp; app: "vscode" | "browser" | "calculator" | "explorer" | "notepad" | "terminal"; label: string }> = [
  { pattern: /\b(?:vs\s*code|vscode|visual studio code)\b/i, app: "vscode", label: "Visual Studio Code" },
  { pattern: /\b(?:browser|chrome|edge|google chrome)\b/i, app: "browser", label: "browser" },
  { pattern: /\b(?:calculator|calc)\b/i, app: "calculator", label: "Calculator" },
  { pattern: /\b(?:file explorer|explorer|files)\b/i, app: "explorer", label: "File Explorer" },
  { pattern: /\b(?:notepad|text editor)\b/i, app: "notepad", label: "Notepad" },
  { pattern: /\b(?:terminal|powershell|command prompt|cmd)\b/i, app: "terminal", label: "Terminal" }
];

function cleanSongQuery(text: string) {
  return text
    .replace(/\b(?:hey\s+neo|hello\s+neo|neo)\b/gi, "")
    .replace(/\b(?:open|play|youtube|on youtube|song|music|video|chalao|chala do|bajao|baja do|khol do)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function runDesktopCommand(raw: string): Promise<DesktopCommandResult> {
  const bridge = window.neoDesktop;
  if (!bridge) return { handled: false };

  const text = raw.trim();

  const youtubeIntent =
    /\b(?:youtube)\b/i.test(text) ||
    /\b(?:play|bajao|baja do|chalao|chala do)\b.*\b(?:song|music|video)\b/i.test(text);

  if (youtubeIntent) {
    const query = cleanSongQuery(text);
    if (!query) return { handled: true, reply: "Kaunsa song ya video play karna hai?" };
    const result = await bridge.searchYouTube(query);
    return { handled: true, reply: result.message };
  }

  const openIntent = /\b(?:open|launch|start|khol|khol do|chalu karo)\b/i.test(text);
  if (openIntent) {
    const alias = appAliases.find((item) => item.pattern.test(text));
    if (alias) {
      const result = alias.app === "vscode" && /\b(?:project|workspace|folder)\b/i.test(text)
        ? await bridge.openWorkspaceInVSCode()
        : await bridge.openApplication(alias.app);
      return { handled: true, reply: result.message };
    }
  }

  if (/\b(?:select|choose|set)\b.*\b(?:project|workspace|folder)\b/i.test(text)) {
    const result = await bridge.selectFolder();
    return {
      handled: true,
      reply: result.success
        ? `Workspace selected: ${result.name}. Ab main isi folder ke andar approved files create ya update kar sakta hoon.`
        : "Workspace selection cancel ho gayi."
    };
  }

  if (/\b(?:open)\b.*\b(?:project|workspace)\b.*\b(?:vs\s*code|vscode)\b/i.test(text)) {
    const result = await bridge.openWorkspaceInVSCode();
    return { handled: true, reply: result.message };
  }

  return { handled: false };
}
