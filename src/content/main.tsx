import { Show, createEffect, onCleanup } from 'solid-js';
import { render } from 'solid-js/web';
import { LeetCopilotLogo } from '../shared/Logo';
import { createPanelController } from './panel-controller';
import { Composer } from './components/composer';
import { MessageList } from './components/message-list';
import { PanelHeader } from './components/panel-header';
import { SetupOverlay } from './components/setup-overlay';
import { ShortcutRow } from './components/shortcut-row';
import { injectShadowStyles, shadowMount } from './layout';
import { PanelMotionOrchestrator } from './motion-choreography';
import './host.less';
import panelStyles from './style.less?inline';

injectShadowStyles(panelStyles);

function App() {
  const panel = createPanelController();
  const motion = new PanelMotionOrchestrator();
  let tabsetRef: HTMLDivElement | undefined;
  let reopenRef: HTMLButtonElement | undefined;

  const stateClass = () => {
    const stage = panel.motionStage();
    if (stage === 'docking') return 'is-docking';
    if (stage === 'expanding') return 'is-opening';
    if (stage === 'folding') return 'is-closing';
    if (stage === 'rebounding') return 'is-rebounding';
    return panel.open() ? 'is-open' : 'is-collapsed';
  };

  createEffect(() => {
    const isOpening = panel.opening();
    const isClosing = panel.closing();
    if (!tabsetRef) return;
    if (isOpening) {
      motion.playExpand(
        { panel: tabsetRef, pill: reopenRef },
        {
          onEdgeImpact: () => panel.setMotionStage('expanding'),
          onDone: panel.finishOpening,
        },
      );
      return;
    }
    if (isClosing) {
      motion.playCollapse(
        { panel: tabsetRef, pill: reopenRef },
        {
          onFolded: () => panel.setMotionStage('rebounding'),
          onDone: panel.finishClosing,
        },
      );
    }
  });

  onCleanup(() => {
    motion.cancel({ panel: tabsetRef, pill: reopenRef });
  });

  return <aside
    tabIndex={-1}
    class={`leetcopilot ${stateClass()} ${panel.busy() ? 'is-busy' : ''} ${panel.busy() && !panel.receivedToken() ? 'is-streaming' : ''} ${panel.isResizing() ? 'is-resizing' : ''}`}
    data-theme={panel.theme()}
    style={{ width: panel.docked() ? `${panel.width()}px` : undefined }}
    data-testid="leetcopilot-panel"
  >
    <div class="leetcopilot-tabset" ref={tabsetRef}>
      <div class="panel-content" aria-hidden={!panel.open()} ref={(el) => { createEffect(() => { el.inert = !panel.open(); }); }}>
        <div class="resize" onMouseDown={panel.resize} title="拖拽调整面板宽度" />
        <PanelHeader
          title={panel.context().title}
          language={panel.context().language}
          providerLabel={panel.providerLabel()}
          modelName={panel.modelName()}
          theme={panel.theme()}
          hideNativeLeet={panel.hideNativeLeet()}
          hasApiKey={panel.hasApiKey()}
          updateAvailable={panel.updateAvailable()}
          latestVersion={panel.latestVersion()}
          useChromeWebStore={panel.useChromeWebStore()}
          onOpenRelease={() => void panel.openRelease()}
          onToggleTheme={() => void panel.toggleTheme()}
          onToggleHideNativeLeet={() => void panel.toggleHideNativeLeet()}
          onResetWidth={panel.resetWidth}
          onCollapse={() => panel.setOpen(false)}
        />
        <ShortcutRow busy={panel.busy()} compact={panel.messages().length > 0} onSend={(text) => void panel.send(text)} />
        <MessageList panel={panel} />
        <Composer panel={panel} />
        <Show when={!panel.hasApiKey()}><SetupOverlay /></Show>
      </div>
    </div>
    <Show when={!panel.open() || panel.opening()}>
      <button
        ref={reopenRef}
        class={`reopen ${panel.busy() ? 'is-busy' : ''}`}
        type="button"
        onClick={() => panel.setOpen(true)}
        title="打开 LeetCopilot"
        aria-label="打开 LeetCopilot"
      >
        <LeetCopilotLogo class="reopen-logo" />
        <span class="reopen-label">{panel.busy() ? '生成中…' : 'LeetCopilot'}</span>
        <Show when={panel.busy()}><span class="streaming-dot" aria-hidden="true" /></Show>
      </button>
    </Show>
  </aside>;
}

render(() => <App />, shadowMount);
