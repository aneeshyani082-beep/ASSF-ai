export type ConnectedAppAccessStatus = 'synced' | 'auth_required' | 'context_only' | 'error';

export interface ConnectedAppBridge {
  id: string;
  name: string;
  url: string;
  platform: string;
  enabled: boolean;
  fullPowerMode: boolean;
  accessStatus: ConnectedAppAccessStatus;
  fetchedSummary: string;
  userNotesOrContext: string;
  lastSyncedAt?: string;
}

export const PILLOWFORT_DEFAULT_URL =
  'https://labs.google.com/pillowfort/title/448a6b14-b75d-4a8c-ba75-24b74ca5917a';

const STORAGE_KEY = 'assf_connected_apps_v1';

export const DEFAULT_CONNECTED_APPS: ConnectedAppBridge[] = [
  {
    id: 'pillowfort-448a6b14',
    name: 'Google Labs Pillowfort App',
    url: PILLOWFORT_DEFAULT_URL,
    platform: 'Google Labs Pillowfort',
    enabled: true,
    fullPowerMode: true,
    accessStatus: 'auth_required',
    fetchedSummary:
      'Experimental Gemini-powered interactive 2D/3D game & app creation project on Google Labs Pillowfort (supports natural-language prompt creation, on-canvas visual edits, mechanics, and remixing). This project URL requires Google browser sign-in to view private scene contents; paste any exported specs, mechanics, points, or prompt details below to give ASSF 100% direct project data.',
    userNotesOrContext: '',
    lastSyncedAt: new Date().toISOString(),
  },
];

export function loadConnectedApps(): ConnectedAppBridge[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_CONNECTED_APPS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONNECTED_APPS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CONNECTED_APPS;
    const hasDefault = parsed.some((a: any) => String(a?.url || '').includes('448a6b14-b75d-4a8c-ba75-24b74ca5917a'));
    return hasDefault ? (parsed as ConnectedAppBridge[]) : [...DEFAULT_CONNECTED_APPS, ...(parsed as ConnectedAppBridge[])];
  } catch {
    return DEFAULT_CONNECTED_APPS;
  }
}

export function saveConnectedApps(apps: ConnectedAppBridge[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(apps.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getActiveConnectedApps(apps?: ConnectedAppBridge[] | null): ConnectedAppBridge[] {
  if (!Array.isArray(apps)) return [];
  return apps.filter((a) => a && a.enabled);
}

export function hasFullPowerConnectedApps(apps?: ConnectedAppBridge[] | null): boolean {
  return getActiveConnectedApps(apps).some((a) => a.fullPowerMode);
}

export function promptReferencesConnectedApp(prompt: string, apps?: ConnectedAppBridge[] | null): boolean {
  const lower = prompt.toLowerCase();
  if (
    /\b(connected\s*app|pillowfort|448a6b14|labs\.google\.com|full\s*power|use\s*(the|this|my)\s*app|point\s*to)\b/i.test(
      lower
    )
  ) {
    return true;
  }
  const active = getActiveConnectedApps(apps);
  return active.some((app) => {
    const nameTokens = app.name
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 3);
    return lower.includes(app.url.toLowerCase()) || nameTokens.some((tok) => lower.includes(tok));
  });
}

export function formatConnectedAppsForPrompt(apps?: ConnectedAppBridge[] | null): string {
  const active = getActiveConnectedApps(apps);
  if (active.length === 0) return 'No external apps currently connected.';

  return active
    .map((app, i) => {
      const lines = [
        `${i + 1}. App Name: "${app.name}" (${app.platform})`,
        `   URL: ${app.url}`,
        `   Access Status: ${app.accessStatus}${app.fullPowerMode ? ' | FULL-POWER MODE: ON' : ''}`,
      ];
      if (app.fetchedSummary?.trim()) {
        lines.push(`   Platform & Page Summary: ${app.fetchedSummary.trim().slice(0, 1800)}`);
      }
      if (app.userNotesOrContext?.trim()) {
        lines.push(`   User Full-Power App Notes / Specs / Data: ${app.userNotesOrContext.trim().slice(0, 4000)}`);
      }
      return lines.join('\n');
    })
    .join('\n\n');
}

export function buildConnectedAppFallbackResponse(
  prompt: string,
  apps?: ConnectedAppBridge[] | null
): { text: string; toolsUsed: string[]; category: string } | null {
  const active = getActiveConnectedApps(apps);
  if (active.length === 0) return null;

  const lower = prompt.toLowerCase().trim();
  const isAskingAboutConnection =
    /\b(what\s+apps?\s+(?:are|is)\s+connected|connected\s+apps?|check\s+(?:my\s+)?app|pillowfort|448a6b14|use\s+full\s+power)\b/i.test(
      lower
    ) && !/\b(make|create|build|generate)\s+.*\b(video|photo|image|website|store|poster|report)\b/i.test(lower);

  if (!isAskingAboutConnection) return null;

  const primary = active[0];
  const notesPreview = primary.userNotesOrContext?.trim()
    ? `\n\nSaved App Points & Context Injected Into Prompts:\n${primary.userNotesOrContext.trim().slice(0, 700)}`
    : `\n\nNote: "${primary.name}" points to a Google Labs link behind your Google sign-in. Open "Connected Apps" above to add any custom prompts, mechanics, or project notes from inside Pillowfort so ASSF uses 100% of your private project data alongside live Gemini reasoning.`;

  return {
    text: `Connected App Bridge is active with ${active.length} connected app(s):\n• ${active
      .map(
        (a) =>
          `${a.name} (${a.platform}) — ${a.url} [${a.fullPowerMode ? 'Full-Power Mode ON' : 'Standard'}${
            a.accessStatus === 'auth_required' ? ' · Sign-in Protected Link' : ` · ${a.accessStatus}`
          }]`
      )
      .join('\n• ')}\n\n${primary.fetchedSummary}${notesPreview}`,
    toolsUsed: ['Connected App Bridge', 'Full-Power Context Engine'],
    category: 'General',
  };
}
