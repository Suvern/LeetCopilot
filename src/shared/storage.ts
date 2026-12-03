import type { ChatMessage, ErrorLog, Settings } from './domain';
import { migrateSettings, type StoredSettings } from './settings-migration';
import { getProviderPreset } from './providers';
const settingsKey = 'leet-copilot:settings';
const errorLogsKey = 'leet-copilot:error-logs';
const historyKey = (id: string) => `leet-copilot:history:${id}`;

let settingsWriteQueue: Promise<void> = Promise.resolve();
let historyWriteQueue: Promise<void> = Promise.resolve();

function enqueueSettingsWrite(task: () => Promise<void>) {
  const next = settingsWriteQueue.then(task, task);
  settingsWriteQueue = next.catch(() => undefined);
  return next;
}

function enqueueHistoryWrite(task: () => Promise<void>) {
  const next = historyWriteQueue.then(task, task);
  historyWriteQueue = next.catch(() => undefined);
  return next;
}

export async function getSettings(): Promise<Settings> {
  const values = await chrome.storage.local.get(settingsKey);
  return migrateSettings(values[settingsKey] as StoredSettings | undefined);
}
export async function saveSettings(settings: Settings) {
  return enqueueSettingsWrite(async () => {
    const normalized = migrateSettings(settings);
    // The active account is authoritative. The legacy `provider` field is kept
    // for backwards compatibility, but must not override a current selection.
    const providerId = normalized.activeProviderId;
    const account = normalized.accounts[providerId];
    const apiKey = normalized.apiKey.trim();
    const model = normalized.model.trim() || account?.model || getProviderPreset(providerId)?.defaultModel || '';
    const accounts = account ? {
      ...normalized.accounts,
      [providerId]: { ...account, providerId, apiKey, model },
    } : normalized.accounts;
    await chrome.storage.local.set({
      [settingsKey]: {
        ...normalized,
        activeProviderId: providerId,
        apiKey,
        model,
        accounts,
        apiKeys: { ...normalized.apiKeys, [providerId]: apiKey },
      },
    });
  });
}
export async function savePreferences(preferences: Pick<Settings, 'theme' | 'hideNativeLeet'>) {
  return enqueueSettingsWrite(async () => {
    const values = await chrome.storage.local.get(settingsKey);
    const current = migrateSettings(values[settingsKey] as StoredSettings | undefined);
    await chrome.storage.local.set({
      [settingsKey]: {
        ...current,
        ...preferences,
      },
    });
  });
}
export async function getErrorLogs(): Promise<ErrorLog[]> {
  const value = await chrome.storage.local.get(errorLogsKey);
  const logs = value[errorLogsKey];
  return Array.isArray(logs) ? logs as ErrorLog[] : [];
}
export async function appendErrorLog(log: Omit<ErrorLog, 'id' | 'createdAt'>): Promise<ErrorLog> {
  const logs = await getErrorLogs();
  const nextLog: ErrorLog = { ...log, id: crypto.randomUUID(), createdAt: Date.now() };
  await chrome.storage.local.set({ [errorLogsKey]: [...logs, nextLog].slice(-50) });
  return nextLog;
}
export async function clearErrorLogs() { await chrome.storage.local.remove(errorLogsKey); }
export async function getHistory(id: string): Promise<ChatMessage[]> {
  const currentKey = historyKey(id);
  const value = await chrome.storage.local.get(currentKey);
  return value[currentKey] ?? [];
}
export async function saveHistory(id: string, messages: ChatMessage[]) {
  return enqueueHistoryWrite(() => chrome.storage.local.set({ [historyKey(id)]: messages.slice(-30) }));
}
export async function clearHistory(id: string) {
  return enqueueHistoryWrite(() => chrome.storage.local.remove(historyKey(id)));
}
