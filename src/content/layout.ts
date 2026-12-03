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

const EDGE_PADDING = 10;
const TOP_OFFSET = 2;
const PANEL_GAP = 6;

export function syncLayout() {
  const layout = host.parentElement as HTMLElement | null;
  const workbench = layout?.querySelector<HTMLElement>(':scope > .flexlayout__layout');
  if (!layout || !workbench) return;
  const isActive = host.dataset.open !== 'false' || host.dataset.closing === 'true';
  layout.style.position = 'relative';
  workbench.style.position = 'absolute';
  workbench.style.top = '0';
  workbench.style.left = '0';
  workbench.style.bottom = '0';
  workbench.style.width = 'auto';

  if (isActive) {
    const sidebarWidth = host.offsetWidth || 408;
    workbench.style.right = `${sidebarWidth + EDGE_PADDING + PANEL_GAP}px`;
    host.style.position = 'absolute';
    host.style.top = `${TOP_OFFSET}px`;
    host.style.right = `${EDGE_PADDING}px`;
    host.style.bottom = `${EDGE_PADDING}px`;
    host.style.height = 'auto';
    host.style.zIndex = '';
    return;
  }

  workbench.style.right = '0px';
  host.style.position = 'absolute';
  host.style.top = 'auto';
  host.style.right = '18px';
  host.style.bottom = '18px';
  host.style.height = 'auto';
  host.style.zIndex = '20';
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
  }
  if (layout) layout.style.position = '';
}

mountHost();
if (!host.parentElement) document.documentElement.append(host);
syncLayout();
