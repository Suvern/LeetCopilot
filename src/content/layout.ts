export const host = document.createElement('div');
host.id = 'leetcopilot-root';

export const shadowRoot = host.attachShadow({ mode: 'open' });
export const shadowStyle = document.createElement('style');
export const shadowMount = document.createElement('div');
shadowMount.style.width = '100%';
shadowMount.style.height = '100%';
shadowRoot.append(shadowStyle, shadowMount);

export function injectShadowStyles(css: string) {
  shadowStyle.textContent = css;
}

export function mountHost() {
  const layout = document.querySelector<HTMLElement>('#qd-content');
  if (layout && host.parentElement !== layout) layout.append(host);
}

const DEFAULT_EDGE_PADDING = 10;
const DEFAULT_PANEL_GAP = 8;
export const PILL_EDGE_TRAVEL = 28;
export const PILL_BOTTOM_INSET = 10;
let cachedStableRightPad: number | undefined;

function setStyleIfChanged(target: CSSStyleDeclaration, prop: 'position' | 'top' | 'left' | 'bottom' | 'right' | 'width' | 'height' | 'zIndex', value: string) {
  if (target[prop] !== value) target[prop] = value;
}

interface LayoutMetrics {
  topOffset: number;
  bottomOffset: number;
  outerRight: number;
  workbenchRightPad: number;
}

function measureLayoutMetrics(layout: HTMLElement, workbench: HTMLElement): LayoutMetrics {
  const layoutRect = layout.getBoundingClientRect();
  const workbenchRect = workbench.getBoundingClientRect();
  const tabsetRects = Array.from(workbench.querySelectorAll<HTMLElement>('.flexlayout__tabset'))
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width > 20 && rect.height > 20);

  if (!tabsetRects.length || layoutRect.height <= 0) {
    return {
      topOffset: 0,
      bottomOffset: DEFAULT_EDGE_PADDING,
      outerRight: DEFAULT_EDGE_PADDING,
      workbenchRightPad: DEFAULT_EDGE_PADDING + DEFAULT_PANEL_GAP,
    };
  }

  const maxRight = Math.max(...tabsetRects.map((rect) => rect.right));
  const minLeft = Math.min(...tabsetRects.map((rect) => rect.left));
  const rightColumn = tabsetRects.filter((rect) => maxRight - rect.right <= 16);
  const leftColumn = tabsetRects.filter((rect) => rect.right < maxRight - 40);

  const colTop = Math.min(...rightColumn.map((rect) => rect.top));
  const colBottom = Math.max(...rightColumn.map((rect) => rect.bottom));
  const topOffset = Math.max(0, Math.round(colTop - layoutRect.top));
  const bottomOffset = Math.max(0, Math.round(layoutRect.bottom - colBottom));

  const outerLeft = Math.round(minLeft - layoutRect.left);
  const outerRight = outerLeft >= 4 && outerLeft <= 24 ? outerLeft : DEFAULT_EDGE_PADDING;

  const rightColMinLeft = Math.min(...rightColumn.map((rect) => rect.left));
  const leftColMaxRight = leftColumn.length ? Math.max(...leftColumn.map((rect) => rect.right)) : rightColMinLeft;
  const columnGap = leftColumn.length
    ? Math.max(4, Math.min(16, Math.round(rightColMinLeft - leftColMaxRight)))
    : DEFAULT_PANEL_GAP;

  const flexRightInset = Math.max(0, Math.min(20, Math.round(workbenchRect.right - maxRight)));
  const workbenchRightPad = outerRight + Math.max(0, columnGap - flexRightInset);

  return { topOffset, bottomOffset, outerRight, workbenchRightPad };
}

export function syncLayout() {
  const layout = host.parentElement as HTMLElement | null;
  const workbench = layout?.querySelector<HTMLElement>(':scope > .flexlayout__layout');
  if (!layout || !workbench) return;

  const layoutStyle = getComputedStyle(layout);
  const padTop = `${parseFloat(layoutStyle.paddingTop) || 0}px`;
  const padLeft = `${parseFloat(layoutStyle.paddingLeft) || 0}px`;
  const padBottom = `${parseFloat(layoutStyle.paddingBottom) || 0}px`;
  const padRight = parseFloat(layoutStyle.paddingRight) || 0;
  const reducedMotion = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  setStyleIfChanged(layout.style, 'position', 'relative');
  if (layout.style.overflowX !== 'hidden') layout.style.overflowX = 'hidden';
  setStyleIfChanged(workbench.style, 'position', 'absolute');
  setStyleIfChanged(workbench.style, 'top', padTop);
  setStyleIfChanged(workbench.style, 'left', padLeft);
  setStyleIfChanged(workbench.style, 'bottom', padBottom);
  setStyleIfChanged(workbench.style, 'width', 'auto');

  const isResizing = host.dataset.resizing === 'true';
  const stage = host.dataset.stage ?? 'none';
  const targetTransition = isResizing || reducedMotion
    ? 'none'
    : stage === 'expanding'
      ? 'right 320ms cubic-bezier(0.22, 1, 0.36, 1)'
      : stage === 'folding'
        ? 'right 260ms cubic-bezier(0.32, 0.72, 0, 1)'
        : 'none';
  if (workbench.style.transition !== targetTransition) workbench.style.transition = targetTransition;

  const metrics = measureLayoutMetrics(layout, workbench);
  if (stage === 'none') cachedStableRightPad = metrics.workbenchRightPad;
  const effectiveRightPad = stage === 'expanding' && cachedStableRightPad !== undefined
    ? cachedStableRightPad
    : metrics.workbenchRightPad;
  const keepWorkbenchNarrow = host.dataset.open !== 'false' && stage !== 'docking';
  const keepHostDocked = keepWorkbenchNarrow || stage === 'folding';

  if (keepWorkbenchNarrow) {
    const sidebarWidth = parseFloat(host.style.width) || host.offsetWidth || 408;
    setStyleIfChanged(workbench.style, 'right', `${sidebarWidth + effectiveRightPad}px`);
  } else {
    setStyleIfChanged(workbench.style, 'right', `${padRight}px`);
  }

  if (keepHostDocked) {
    setStyleIfChanged(host.style, 'position', 'absolute');
    setStyleIfChanged(host.style, 'top', `${metrics.topOffset}px`);
    setStyleIfChanged(host.style, 'right', `${metrics.outerRight}px`);
    setStyleIfChanged(host.style, 'bottom', `${metrics.bottomOffset}px`);
    setStyleIfChanged(host.style, 'height', 'auto');
    setStyleIfChanged(host.style, 'zIndex', stage === 'folding' || stage === 'expanding' ? '20' : '');
    return;
  }

  setStyleIfChanged(host.style, 'position', 'absolute');
  setStyleIfChanged(host.style, 'top', 'auto');
  setStyleIfChanged(host.style, 'right', `${metrics.outerRight + PILL_EDGE_TRAVEL}px`);
  setStyleIfChanged(host.style, 'bottom', `${metrics.bottomOffset + PILL_BOTTOM_INSET}px`);
  setStyleIfChanged(host.style, 'height', 'auto');
  setStyleIfChanged(host.style, 'zIndex', '20');
}

export function resetLayout() {
  const layout = host.parentElement as HTMLElement | null;
  const workbench = layout?.querySelector<HTMLElement>(':scope > .flexlayout__layout');
  if (workbench) {
    workbench.style.position = '';
    workbench.style.top = '';
    workbench.style.left = '';
    workbench.style.bottom = '';
    workbench.style.right = '';
    workbench.style.width = '';
    workbench.style.transition = '';
  }
  if (layout) {
    layout.style.position = '';
    layout.style.overflowX = '';
  }
}

mountHost();
if (!host.parentElement) document.documentElement.append(host);
syncLayout();
