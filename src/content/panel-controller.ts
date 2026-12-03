import { batch, createEffect, createSignal, onCleanup, onMount, type Accessor } from 'solid-js';
import { clearErrorLogs, clearHistory, getErrorLogs, getHistory, getSettings, saveHistory, savePreferences } from '../shared/storage';
import { getProviderPreset } from '../shared/providers';
import { getActiveAccount } from '../shared/settings';
import { extractCodeAction } from '../shared/parse';
import { CHAT_PORT_NAME, type BackgroundEvent, type VersionCheckResponse } from '../shared/messages';
import type { ChatMessage, ErrorLog, ProblemContext, Settings, Theme } from '../shared/domain';
import { extractContext, extractContextWithEditor } from './context-extractor';
import { host, mountHost, resetLayout, shadowRoot, syncLayout } from './layout';

const PANEL_WIDTH_KEY = 'leet-copilot:panel-width';
const DEFAULT_PANEL_WIDTH = 408;

export type MotionStage = 'none' | 'docking' | 'expanding' | 'folding' | 'rebounding';

export interface PanelController {
  context: Accessor<ProblemContext>;
  messages: Accessor<ChatMessage[]>;
  draft: Accessor<string>;
  open: Accessor<boolean>;
  opening: Accessor<boolean>;
  closing: Accessor<boolean>;
  motionStage: Accessor<MotionStage>;
  docked: Accessor<boolean>;
  busy: Accessor<boolean>;
  error: Accessor<string>;
  errorLogs: Accessor<ErrorLog[]>;
  errorLogId: Accessor<string | undefined>;
  showErrorLogs: Accessor<boolean>;
  receivedToken: Accessor<boolean>;
  width: Accessor<number>;
  isResizing: Accessor<boolean>;
  theme: Accessor<Theme | 'auto'>;
  hideNativeLeet: Accessor<boolean>;
  providerLabel: Accessor<string>;
  modelName: Accessor<string>;
  hasApiKey: Accessor<boolean>;
  updateAvailable: Accessor<boolean>;
  latestVersion: Accessor<string | undefined>;
  useChromeWebStore: Accessor<boolean>;
  copiedId: Accessor<string | null>;
  appliedId: Accessor<string | null>;
  isAtBottom: Accessor<boolean>;
  setDraft: (value: string) => void;
  setOpen: (value: boolean) => void;
  setMotionStage: (stage: MotionStage) => void;
  finishOpening: () => void;
  finishClosing: () => void;
  setShowErrorLogs: (value: boolean) => void;
  clearError: () => void;
  refresh: () => Promise<void>;
  send: (text?: string) => Promise<void>;
  cancel: () => void;
  applyCode: (action: ReturnType<typeof extractCodeAction>, messageId?: string) => Promise<void>;
  resize: (event: MouseEvent) => void;
  resetWidth: () => void;
  toggleTheme: () => Promise<void>;
  toggleHideNativeLeet: () => Promise<void>;
  copy: (text: string, feedbackId?: string) => Promise<void>;
  reset: () => Promise<void>;
  openErrorLogs: () => Promise<void>;
  openRelease: () => Promise<void>;
  scrollToBottom: () => void;
  onConversationScroll: (event: Event) => void;
  setScrollArea: (element: HTMLDivElement) => void;
}

const uid = () => crypto.randomUUID();

export function createPanelController(): PanelController {
  const [context, setContext] = createSignal(extractContext());
  const [messages, setMessages] = createSignal<ChatMessage[]>([]);
  const [draft, setDraft] = createSignal('');
  const [open, setOpenSignal] = createSignal(true);
  const [opening, setOpening] = createSignal(false);
  const [closing, setClosing] = createSignal(false);
  const [motionStage, setMotionStage] = createSignal<MotionStage>('none');
  const [busy, setBusy] = createSignal(false);
  const docked = () => (open() && motionStage() !== 'docking') || motionStage() === 'folding';
  const [error, setError] = createSignal('');
  const [errorLogs, setErrorLogs] = createSignal<ErrorLog[]>([]);
  const [errorLogId, setErrorLogId] = createSignal<string>();
  const [showErrorLogs, setShowErrorLogs] = createSignal(false);
  const [receivedToken, setReceivedToken] = createSignal(false);
  const [width, setWidth] = createSignal(DEFAULT_PANEL_WIDTH);
  const [isResizing, setIsResizing] = createSignal(false);
  const [theme, setTheme] = createSignal<Theme | 'auto'>('auto');
  const [hideNativeLeet, setHideNativeLeet] = createSignal(false);
  const [providerLabel, setProviderLabel] = createSignal('DeepSeek');
  const [modelName, setModelName] = createSignal('');
  const [hasApiKey, setHasApiKey] = createSignal(false);
  const [updateAvailable, setUpdateAvailable] = createSignal(false);
  const [latestVersion, setLatestVersion] = createSignal<string>();
  const [releaseUrl, setReleaseUrl] = createSignal<string>();
  const [useChromeWebStore, setUseChromeWebStore] = createSignal(false);
  const [copiedId, setCopiedId] = createSignal<string | null>(null);
  const [appliedId, setAppliedId] = createSignal<string | null>(null);
  const [isAtBottom, setIsAtBottom] = createSignal(true);
  let requestId = '';
  let scrollArea: HTMLDivElement | undefined;
  let stickToBottom = true;
  let programmaticScrollUntil = 0;
  let nativeRestoreRequested = false;
  let contextLoadId = 0;
  let sendingLock = false;
  let chatPort: chrome.runtime.Port | undefined;
  let historySaveTimer: ReturnType<typeof setTimeout> | undefined;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let applyTimer: ReturnType<typeof setTimeout> | undefined;
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  const clearTransitionTimers = () => {
    if (openTimer !== undefined) {
      clearTimeout(openTimer);
      openTimer = undefined;
    }
    if (closeTimer !== undefined) {
      clearTimeout(closeTimer);
      closeTimer = undefined;
    }
  };

  const finishOpening = () => {
    if (openTimer !== undefined) {
      clearTimeout(openTimer);
      openTimer = undefined;
    }
    batch(() => {
      setOpening(false);
      setMotionStage('none');
    });
  };

  const finishClosing = () => {
    if (closeTimer !== undefined) {
      clearTimeout(closeTimer);
      closeTimer = undefined;
    }
    batch(() => {
      setClosing(false);
      setMotionStage('none');
    });
  };

  const setOpen = (next: boolean) => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    clearTransitionTimers();
    if (next) {
      if (open() && !closing()) return;
      batch(() => {
        setClosing(false);
        setOpenSignal(true);
        setOpening(!reduced);
        setMotionStage(reduced ? 'none' : 'docking');
      });
      if (!reduced) {
        openTimer = setTimeout(() => {
          openTimer = undefined;
          finishOpening();
        }, 760);
      }
      return;
    }
    if (!open() && !closing()) return;
    batch(() => {
      setOpening(false);
      setOpenSignal(false);
      setClosing(!reduced);
      setMotionStage(reduced ? 'none' : 'folding');
    });
    if (!reduced) {
      closeTimer = setTimeout(() => {
        closeTimer = undefined;
        finishClosing();
      }, 700);
    }
  };

  const cancelPendingHistorySave = () => {
    if (historySaveTimer !== undefined) {
      clearTimeout(historySaveTimer);
      historySaveTimer = undefined;
    }
  };

  const flushHistorySave = () => {
    cancelPendingHistorySave();
    const id = context().id;
    const current = messages();
    if (id && current.length) void saveHistory(id, current);
  };

  const scheduleHistorySave = () => {
    if (historySaveTimer !== undefined) return;
    historySaveTimer = setTimeout(() => {
      historySaveTimer = undefined;
      flushHistorySave();
    }, 1500);
  };

  const handleBackgroundEvent = (data: BackgroundEvent) => {
    if (!data || data.requestId !== requestId) return;
    if (data.type === 'delta') {
      setReceivedToken(true);
      setMessages((items) => items.map((item) => item.id === requestId ? { ...item, content: item.content + data.text } : item));
      scheduleHistorySave();
      return;
    }
    if (data.type === 'done') {
      setBusy(false);
      flushHistorySave();
      return;
    }
    if (data.type === 'error') {
      setBusy(false);
      setMessages((items) => items.filter((item) => !(item.id === requestId && !item.content)));
      setErrorLogId(data.errorLogId);
      setError(data.message);
      flushHistorySave();
    }
  };

  const ensureChatPort = () => {
    if (chatPort) return chatPort;
    const port = chrome.runtime.connect({ name: CHAT_PORT_NAME });
    port.onMessage.addListener((data: BackgroundEvent) => handleBackgroundEvent(data));
    port.onDisconnect.addListener(() => {
      if (chatPort !== port) return;
      chatPort = undefined;
      if (busy()) {
        setBusy(false);
        setMessages((items) => items.filter((item) => !(item.id === requestId && !item.content)));
        setError('与扩展后台的连接已中断，请重试。');
        flushHistorySave();
      }
    });
    chatPort = port;
    return port;
  };

  const clearConversationState = () => {
    cancelPendingHistorySave();
    setMessages([]);
    setDraft('');
    setBusy(false);
    setError('');
    setErrorLogs([]);
    setErrorLogId();
    setShowErrorLogs(false);
    setReceivedToken(false);
  };

  const refresh = async () => {
    const loadId = ++contextLoadId;
    const initialContext = extractContext();
    if (initialContext.id !== context().id) {
      if (busy() && requestId) {
        if (chatPort) chatPort.postMessage({ type: 'cancel', requestId });
        else void chrome.runtime.sendMessage({ type: 'cancel', requestId });
      }
      requestId = '';
      batch(clearConversationState);
      setContext(initialContext);
      stickToBottom = true;
    }
    const next = await extractContextWithEditor();
    const history = await getHistory(next.id);
    if (loadId !== contextLoadId) return;
    batch(() => {
      setContext(next);
      setMessages(history);
      setError('');
      setErrorLogs([]);
      setErrorLogId();
      setShowErrorLogs(false);
      setReceivedToken(false);
    });
  };

  const syncContext = async () => {
    if (extractContext().id !== context().id) { void refresh().catch(() => undefined); return; }
    const next = await extractContextWithEditor();
    if (next.id !== context().id) { void refresh().catch(() => undefined); return; }
    setContext(next);
  };

  const nativeSelectionPopups = () => [...document.querySelectorAll<HTMLElement>('[class*="z-50"]')].filter((element) => (element.textContent || '').includes('问下'));
  const closeNativeLeet = () => {
    const tab = document.querySelector<HTMLElement>('#ai-agent_tab');
    const tabset = tab?.closest('.flexlayout__tabset');
    const close = tabset?.querySelector<HTMLElement>('.flexlayout__tab_button_trailing[title="Close"], .flexlayout__tab_button_trailing');
    close?.click();
    tabset?.querySelector<HTMLElement>('.flexlayout__tabset_content')?.setAttribute('aria-hidden', 'true');
    nativeSelectionPopups().forEach((element) => { element.dataset.leetcopilotHidden = 'true'; element.hidden = true; element.style.display = 'none'; });
  };
  const showNativeLeet = () => {
    const control = document.querySelector<HTMLElement>('[aria-label="问下 Leet"]');
    const target = control?.closest('.ai-agent-guide') as HTMLElement | null;
    if (target) {
      delete target.dataset.leetcopilotHidden;
      target.hidden = false;
      target.style.display = '';
    }
    nativeSelectionPopups().forEach((element) => { if (element.dataset.leetcopilotHidden === 'true') { delete element.dataset.leetcopilotHidden; element.hidden = false; element.style.display = ''; } });
    if (!document.querySelector('#ai-agent_tab')) control?.click();
  };
  const syncNativeLeet = (hide: boolean) => {
    const control = document.querySelector<HTMLElement>('[aria-label="问下 Leet"]');
    const target = control?.closest('.ai-agent-guide') as HTMLElement | null;
    if (target) {
      if (hide) {
        target.dataset.leetcopilotHidden = 'true';
        target.hidden = true;
        target.style.display = 'none';
      } else if (target.dataset.leetcopilotHidden === 'true') {
        delete target.dataset.leetcopilotHidden;
        target.hidden = false;
        target.style.display = '';
      }
    }
    if (hide) closeNativeLeet();
    else if (nativeRestoreRequested) {
      nativeRestoreRequested = false;
      showNativeLeet();
    }
  };

  const send = async (text = draft()) => {
    const value = text.trim();
    if (!value || busy() || sendingLock) return;
    sendingLock = true;
    try {
      const settings = await getSettings();
      const account = getActiveAccount(settings);
      const providerLabel = getProviderPreset(settings.activeProviderId, account)?.label ?? settings.activeProviderId;
      if (!account?.apiKey.trim()) { setError(`尚未设置${providerLabel} API Key。请点击浏览器工具栏中的 LeetCopilot 图标完成设置。`); return; }
      batch(() => { setError(''); setErrorLogs([]); setErrorLogId(); setShowErrorLogs(false); setReceivedToken(false); });
      stickToBottom = true;
      setIsAtBottom(true);
      const currentRequestId = uid();
      requestId = currentRequestId;
      const currentMessages = messages();
      const user: ChatMessage = { id: uid(), role: 'user', content: value, createdAt: Date.now() };
      const assistant: ChatMessage = { id: currentRequestId, role: 'assistant', content: '', createdAt: Date.now() };
      setMessages([...currentMessages, user, assistant]);
      setDraft('');
      setBusy(true);
      flushHistorySave();
      try {
        const problem = await extractContextWithEditor();
        setContext(problem);
        const port = ensureChatPort();
        port.postMessage({ type: 'chat', requestId: currentRequestId, problem, messages: [...currentMessages, user] });
      } catch (sendError) {
        setBusy(false);
        setMessages((items) => items.filter((item) => item.id !== currentRequestId));
        flushHistorySave();
        setError(sendError instanceof Error ? sendError.message : '请求失败，请重试。');
      }
    } finally {
      sendingLock = false;
    }
  };

  const cancel = () => {
    if (!busy()) return;
    if (chatPort) chatPort.postMessage({ type: 'cancel', requestId });
    else void chrome.runtime.sendMessage({ type: 'cancel', requestId });
    setMessages((items) => items.filter((item) => item.id !== requestId));
    setBusy(false);
    flushHistorySave();
  };

  const applyCode = async (action: ReturnType<typeof extractCodeAction>, messageId?: string) => {
    if (!action) { setError('这段回答没有可安全应用的代码。局部代码必须带有 diff 行号。'); return; }
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'apply-code',
        code: action.code,
        ...(action.kind === 'patch' ? { startLine: action.startLine, endLine: action.endLine, ...(action.edits ? { edits: action.edits } : {}) } : {}),
      });
      if (!response?.ok) { setError(response?.error ?? '无法更新代码编辑器。'); return; }
      setError('');
      if (messageId) {
        if (applyTimer !== undefined) clearTimeout(applyTimer);
        setAppliedId(messageId);
        applyTimer = setTimeout(() => {
          applyTimer = undefined;
          setAppliedId(null);
        }, 2000);
      }
      await syncContext();
    } catch (applyError) {
      setError(applyError instanceof Error ? applyError.message : '无法更新代码编辑器。');
    }
  };

  const persistWidth = (value: number) => {
    void chrome.storage?.local?.set?.({ [PANEL_WIDTH_KEY]: value }).catch(() => undefined);
  };

  const resize = (event: MouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = width();
    setIsResizing(true);
    let latestWidth = startWidth;
    const move = (moveEvent: MouseEvent) => {
      latestWidth = Math.max(340, Math.min(620, startWidth + startX - moveEvent.clientX));
      setWidth(latestWidth);
    };
    const up = () => {
      setIsResizing(false);
      persistWidth(latestWidth);
      document.removeEventListener('mousemove', move);
      document.removeEventListener('mouseup', up);
    };
    document.addEventListener('mousemove', move);
    document.addEventListener('mouseup', up);
  };

  const resetWidth = () => {
    setWidth(DEFAULT_PANEL_WIDTH);
    persistWidth(DEFAULT_PANEL_WIDTH);
  };

  const resolvedTheme = (): Theme => {
    const current = theme();
    if (current === 'dark' || current === 'light') return current;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  };

  const toggleTheme = async () => {
    const nextTheme: Theme = resolvedTheme() === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    await savePreferences({ theme: nextTheme, hideNativeLeet: hideNativeLeet() });
  };

  const toggleHideNativeLeet = async () => {
    const next = !hideNativeLeet();
    nativeRestoreRequested = !next;
    setHideNativeLeet(next);
    syncNativeLeet(next);
    await savePreferences({ theme: theme(), hideNativeLeet: next });
  };

  const applySettingsSnapshot = (settings: Settings) => {
    const account = getActiveAccount(settings);
    const preset = getProviderPreset(settings.activeProviderId, account);
    setHasApiKey(Object.values(settings.accounts).some((item) => item.apiKey.trim()));
    setProviderLabel(preset?.label ?? account?.customName?.trim() ?? settings.activeProviderId);
    setModelName((account?.model || settings.model || preset?.defaultModel || '').trim());
    if (settings.hideNativeLeet !== hideNativeLeet()) nativeRestoreRequested = !settings.hideNativeLeet;
    setTheme(settings.theme);
    setHideNativeLeet(settings.hideNativeLeet);
    syncNativeLeet(settings.hideNativeLeet);
  };

  const reset = async () => {
    const activeRequestId = requestId;
    if (busy() && activeRequestId) {
      if (chatPort) chatPort.postMessage({ type: 'cancel', requestId: activeRequestId });
      else void chrome.runtime.sendMessage({ type: 'cancel', requestId: activeRequestId });
    }
    requestId = '';
    batch(clearConversationState);
    await Promise.all([clearHistory(context().id), clearErrorLogs()]);
  };

  const clearShortcut = (event: KeyboardEvent) => {
    if ((!event.ctrlKey && !event.metaKey) || !event.shiftKey || event.key !== 'Backspace') return;
    const inHost = event.composedPath().includes(host) || host.matches(':focus-within') || shadowRoot.activeElement !== null;
    if (!inHost) return;
    event.preventDefault();
    void reset();
  };

  const clearError = () => {
    setError('');
    setShowErrorLogs(false);
  };

  const openErrorLogs = async () => {
    const logs = await getErrorLogs();
    setErrorLogs(errorLogId() ? logs.filter((log) => log.id === errorLogId()) : logs.filter((log) => log.requestId === requestId));
    setShowErrorLogs(true);
  };

  const openRelease = async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'open-release', url: releaseUrl() });
    } catch {
      // 扩展重载后旧页面上下文可能失效，不让点击产生未捕获异常。
    }
  };

  onMount(() => {
    void refresh().catch(() => {
      // 扩展重载期间 storage 上下文可能失效，等待页面刷新即可恢复。
    });
    void (async () => {
      try {
        const response = await chrome.runtime.sendMessage({ type: 'check-version' }) as VersionCheckResponse;
        if (!response?.ok || !response.updateAvailable) return;
        setUpdateAvailable(true);
        setLatestVersion(response.latestVersion);
        setReleaseUrl(response.updateUrl ?? response.releaseUrl);
        setUseChromeWebStore(response.useChromeWebStore === true);
      } catch {
        // Version checks are best-effort and must not block the panel.
      }
    })();
    void chrome.storage?.local?.get?.(PANEL_WIDTH_KEY).then((values) => {
      const stored = values?.[PANEL_WIDTH_KEY];
      if (typeof stored === 'number' && stored >= 340 && stored <= 620) setWidth(stored);
    }).catch(() => undefined);
    void getSettings().then(applySettingsSnapshot).catch(() => { setHasApiKey(false); setTheme('auto'); setHideNativeLeet(false); syncNativeLeet(false); });
    const storageListener = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area !== 'local' || !changes['leet-copilot:settings']) return;
      void getSettings().then(applySettingsSnapshot);
    };
    chrome.storage.onChanged.addListener(storageListener);
    document.addEventListener('keydown', clearShortcut, true);
    const onPageHide = () => flushHistorySave();
    window.addEventListener('pagehide', onPageHide);
    let mutationTimer: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => {
      mountHost();
      if (mutationTimer !== undefined) return;
      mutationTimer = setTimeout(() => {
        mutationTimer = undefined;
        syncLayout();
        syncNativeLeet(hideNativeLeet());
        void syncContext();
      }, 250);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const hydration = setTimeout(() => { syncLayout(); void syncContext(); }, 1200);
    const resizeObserver = new ResizeObserver(syncLayout);
    resizeObserver.observe(host);
    const layoutEl = host.parentElement;
    const workbenchEl = layoutEl?.querySelector<HTMLElement>(':scope > .flexlayout__layout');
    if (layoutEl) resizeObserver.observe(layoutEl);
    if (workbenchEl) resizeObserver.observe(workbenchEl);
    window.addEventListener('resize', syncLayout);
    onCleanup(() => {
      chatPort?.disconnect();
      chatPort = undefined;
      cancelPendingHistorySave();
      if (copyTimer !== undefined) clearTimeout(copyTimer);
      if (applyTimer !== undefined) clearTimeout(applyTimer);
      clearTransitionTimers();
      chrome.storage.onChanged.removeListener(storageListener);
      document.removeEventListener('keydown', clearShortcut, true);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('resize', syncLayout);
      observer.disconnect();
      resizeObserver.disconnect();
      clearTimeout(hydration);
      if (mutationTimer !== undefined) clearTimeout(mutationTimer);
      resetLayout();
    });
  });

  const performScrollToBottom = (smooth: boolean) => {
    if (!scrollArea) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const useSmooth = smooth && !reduced;
    programmaticScrollUntil = Date.now() + (useSmooth ? 550 : 80);
    scrollArea.scrollTo({ top: scrollArea.scrollHeight, behavior: useSmooth ? 'smooth' : 'auto' });
  };

  const scrollToBottom = () => {
    stickToBottom = true;
    setIsAtBottom(true);
    performScrollToBottom(true);
  };

  createEffect(() => {
    messages();
    if (stickToBottom) queueMicrotask(() => performScrollToBottom(!busy()));
  });
  createEffect(() => {
    const isOpen = open();
    const isClosing = closing();
    const stage = motionStage();
    const isDocked = docked();
    host.dataset.open = isOpen ? 'true' : 'false';
    host.dataset.closing = isClosing ? 'true' : 'false';
    host.dataset.stage = stage;
    host.dataset.resizing = isResizing() ? 'true' : 'false';
    host.style.width = isDocked ? `${width()}px` : 'auto';
    syncLayout();
    requestAnimationFrame(syncLayout);
    if (isOpen && stickToBottom) requestAnimationFrame(() => performScrollToBottom(false));
  });

  return {
    context, messages, draft, open, opening, closing, motionStage, docked, busy, error, errorLogs, errorLogId, showErrorLogs, receivedToken, width, isResizing, theme, hideNativeLeet, providerLabel, modelName, hasApiKey, updateAvailable, latestVersion, useChromeWebStore, copiedId, appliedId, isAtBottom,
    setDraft, setOpen, setMotionStage, finishOpening, finishClosing, setShowErrorLogs, clearError, refresh, send, cancel, applyCode, resize, resetWidth, toggleTheme, toggleHideNativeLeet,
    copy: async (text, feedbackId = 'message') => {
      await navigator.clipboard.writeText(text);
      if (copyTimer !== undefined) clearTimeout(copyTimer);
      setCopiedId(feedbackId);
      copyTimer = setTimeout(() => {
        copyTimer = undefined;
        setCopiedId(null);
      }, 1800);
    },
    reset, openErrorLogs, openRelease, scrollToBottom,
    onConversationScroll: (event) => {
      const target = event.currentTarget as HTMLDivElement;
      const atBottom = target.scrollHeight - target.scrollTop - target.clientHeight < 32;
      if (atBottom) {
        programmaticScrollUntil = 0;
        stickToBottom = true;
        setIsAtBottom(true);
        return;
      }
      if (Date.now() < programmaticScrollUntil) return;
      stickToBottom = false;
      setIsAtBottom(false);
    },
    setScrollArea: (element) => {
      scrollArea = element;
      const onUserIntent = () => { programmaticScrollUntil = 0; };
      element.addEventListener('wheel', onUserIntent, { passive: true });
      element.addEventListener('touchstart', onUserIntent, { passive: true });
    },
  };
}
