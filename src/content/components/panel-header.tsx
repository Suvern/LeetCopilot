import { Show, createSignal, onCleanup, onMount } from 'solid-js';
import { MoonIcon, PanelRightCloseIcon, RotateCcwIcon, SlidersHorizontalIcon, SunIcon } from 'lucide-solid';
import type { Language, Theme } from '../../shared/domain';
import { LeetCopilotLogo } from '../../shared/Logo';

interface PanelHeaderProps {
  title: string;
  language: Language;
  providerLabel: string;
  modelName: string;
  theme: Theme | 'auto';
  hideNativeLeet: boolean;
  hasApiKey: boolean;
  updateAvailable: boolean;
  latestVersion?: string;
  useChromeWebStore: boolean;
  onCollapse: () => void;
  onOpenRelease: () => void;
  onToggleTheme: () => void;
  onToggleHideNativeLeet: () => void;
  onResetWidth: () => void;
}

export function PanelHeader(props: PanelHeaderProps) {
  const [menuOpen, setMenuOpen] = createSignal(false);
  let headerRef: HTMLElement | undefined;

  const isDark = () => {
    if (props.theme === 'dark') return true;
    if (props.theme === 'light') return false;
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  };

  onMount(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!menuOpen() || !headerRef) return;
      if (!event.composedPath().includes(headerRef)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (menuOpen() && event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    onCleanup(() => {
      document.removeEventListener('mousedown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    });
  });

  return <header class="panel-header" ref={headerRef}>
    <div class="panel-header-main">
      <div class="brand-title">
        <LeetCopilotLogo class="logo" />
        <div class="brand-meta">
          <div class="brand-name-row">
            <strong>LeetCopilot</strong>
            <span class="lang-pill">{props.language}</span>
          </div>
          <span class="problem-title" title={props.title}>{props.title}</span>
        </div>
      </div>
      <div class="header-actions">
        <button
          type="button"
          class="icon-btn"
          onClick={props.onToggleTheme}
          title={isDark() ? '切换为浅色模式' : '切换为深色模式'}
          aria-label={isDark() ? '切换为浅色模式' : '切换为深色模式'}
        >
          <Show when={isDark()} fallback={<MoonIcon aria-hidden="true" />}>
            <SunIcon aria-hidden="true" />
          </Show>
        </button>
        <button
          type="button"
          class={`icon-btn ${menuOpen() ? 'is-active' : ''}`}
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen()}
          aria-haspopup="dialog"
          title="快捷设置与模型信息"
          aria-label="快捷设置与模型信息"
        >
          <SlidersHorizontalIcon aria-hidden="true" />
        </button>
        <button type="button" class="icon-btn" onClick={props.onCollapse} title="收起面板" aria-label="收起面板">
          <PanelRightCloseIcon aria-hidden="true" />
        </button>
      </div>
    </div>

    <Show when={menuOpen()}>
      <div class="quick-settings" role="dialog" aria-label="快捷设置">
        <div class="quick-settings-row">
          <span class="quick-settings-label">当前模型</span>
          <span class="quick-settings-value" title={props.modelName}>{props.providerLabel}{props.modelName ? ` · ${props.modelName}` : ''}</span>
        </div>
        <div class="quick-settings-row">
          <span class="quick-settings-label">深色模式</span>
          <button type="button" class={`mini-toggle ${isDark() ? 'is-on' : ''}`} role="switch" aria-checked={isDark()} onClick={props.onToggleTheme}>
            <span class="mini-toggle-thumb" />
          </button>
        </div>
        <div class="quick-settings-row">
          <span class="quick-settings-label">隐藏原生 Leet 面板</span>
          <button type="button" class={`mini-toggle ${props.hideNativeLeet ? 'is-on' : ''}`} role="switch" aria-checked={props.hideNativeLeet} onClick={props.onToggleHideNativeLeet}>
            <span class="mini-toggle-thumb" />
          </button>
        </div>
        <div class="quick-settings-footer">
          <button type="button" class="quick-reset-btn" onClick={() => { props.onResetWidth(); setMenuOpen(false); }}>
            <RotateCcwIcon aria-hidden="true" />重置宽度
          </button>
          <span class="quick-settings-hint">{props.hasApiKey ? '切换平台/Key 请点击浏览器扩展图标' : '请点击浏览器扩展图标配置 API Key'}</span>
        </div>
      </div>
    </Show>

    {props.updateAvailable && <button class="update-card" type="button" onClick={props.onOpenRelease} title={props.latestVersion ? `发现 ${props.latestVersion}，点击查看更新页面` : '点击查看更新页面'}>
      <strong>发现新版本</strong>
      <span>{props.useChromeWebStore
        ? 'LeetCopilot 已上架 Chrome 插件商店，请移除本插件，然后从 Chrome 插件商店重新下载'
        : '请前往 GitHub 下载最新 Release，然后解压到插件现有目录，在 chrome://extensions/ 页面点击“更新”'}</span>
    </button>}
  </header>;
}
