import { animate, stagger, type AnimationPlaybackControls } from 'motion';
import { PILL_EDGE_TRAVEL } from './layout';

export interface MotionRefs {
  panel: HTMLElement;
  pill?: HTMLElement;
  edge?: HTMLElement;
}

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];
const EASE_LAUNCH: [number, number, number, number] = [0.32, 0, 0.18, 1];

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function getSectionTargets(panel: HTMLElement) {
  return Array.from(panel.querySelectorAll<HTMLElement>('.panel-header, .shortcut-row, .messages, .composer'));
}

function clearStyles(elements: Array<HTMLElement | undefined>, props: Array<'transform' | 'opacity' | 'borderRadius'>) {
  for (const el of elements) {
    if (!el) continue;
    for (const prop of props) el.style[prop] = '';
  }
}

export class PanelMotionOrchestrator {
  private activeControls: AnimationPlaybackControls[] = [];
  private runId = 0;

  cancel(refs?: Partial<MotionRefs>) {
    this.runId += 1;
    for (const control of this.activeControls) control.stop();
    this.activeControls = [];
    if (refs?.panel) {
      clearStyles([refs.panel, ...getSectionTargets(refs.panel)], ['transform', 'opacity', 'borderRadius']);
    }
    if (refs?.pill) clearStyles([refs.pill], ['transform', 'opacity']);
    if (refs?.edge) clearStyles([refs.edge], ['transform', 'opacity']);
  }

  private track(controls: AnimationPlaybackControls[], runId: number, onDone?: () => void) {
    this.activeControls = controls;
    void Promise.all(controls.map((c) => c.finished.catch(() => undefined))).then(() => {
      if (this.runId !== runId) return;
      this.activeControls = [];
      onDone?.();
    });
  }

  playExpand(refs: MotionRefs, onDone?: () => void) {
    this.cancel(refs);
    const currentRun = ++this.runId;
    const { panel, pill, edge } = refs;
    const sections = getSectionTargets(panel);

    if (prefersReducedMotion()) {
      panel.style.opacity = '0';
      const fade = animate(panel, { opacity: [0, 1] }, { duration: 0.14, ease: EASE_OUT });
      this.track([fade], currentRun, () => {
        clearStyles([panel], ['opacity']);
        onDone?.();
      });
      return;
    }

    const controls: AnimationPlaybackControls[] = [];

    // 1) Pre-stage the panel hidden at the bottom-right edge contact anchor.
    panel.style.transformOrigin = '100% 100%';
    panel.style.opacity = '0.01';
    panel.style.transform = 'translate3d(10px, 6px, 0) scale(0.22)';
    panel.style.borderRadius = '28px';

    if (sections.length) {
      for (const section of sections) {
        section.style.opacity = '0.01';
        section.style.transform = 'translate3d(0, 10px, 0)';
      }
    }

    // 2) Floating pill springs rightward until its right edge strikes the dock edge.
    if (pill) {
      controls.push(
        animate(
          pill,
          {
            x: [0, -5, PILL_EDGE_TRAVEL, PILL_EDGE_TRAVEL],
            scaleX: [1, 0.92, 1.12, 0.72],
            scaleY: [1, 1.07, 0.90, 1.18],
            opacity: [1, 1, 1, 0],
          },
          {
            duration: 0.25,
            times: [0, 0.15, 0.62, 1],
            ease: EASE_LAUNCH,
          },
        ),
      );
    }

    // 3) Edge impact beam flashes upward along the right border as the pill hits.
    if (edge) {
      edge.style.transformOrigin = '100% 100%';
      controls.push(
        animate(
          edge,
          {
            opacity: [0, 0.95, 0],
            scaleY: [0.06, 0.92, 1],
            scaleX: [1.8, 1, 0.4],
          },
          {
            delay: 0.145,
            duration: 0.34,
            times: [0, 0.3, 1],
            ease: EASE_OUT,
          },
        ),
      );
    }

    // 4) Panel expands out from the bottom-right edge with spring physics.
    const impactDelay = pill ? 0.145 : 0;
    controls.push(
      animate(
        panel,
        {
          opacity: [0.01, 1],
          borderRadius: ['28px', '8px'],
        },
        {
          opacity: { delay: impactDelay, duration: 0.15, ease: EASE_OUT },
          borderRadius: { delay: impactDelay, duration: 0.28, ease: EASE_OUT },
        },
      ),
      animate(
        panel,
        {
          scale: [0.22, 1],
          x: [10, 0],
          y: [6, 0],
        },
        {
          delay: impactDelay,
          type: 'spring',
          stiffness: 410,
          damping: 26,
          mass: 0.88,
        },
      ),
    );

    // 5) Interior sections cascade in after the shell starts opening.
    if (sections.length) {
      controls.push(
        animate(
          sections,
          { opacity: [0.01, 1], y: [10, 0] },
          {
            delay: stagger(0.032, { startDelay: impactDelay + 0.06 }),
            duration: 0.24,
            ease: EASE_OUT,
          },
        ),
      );
    }

    this.track(controls, currentRun, () => {
      clearStyles([panel, ...sections], ['transform', 'opacity', 'borderRadius']);
      if (pill) clearStyles([pill], ['transform', 'opacity']);
      if (edge) clearStyles([edge], ['transform', 'opacity']);
      onDone?.();
    });
  }

  playCollapse(refs: MotionRefs, onDone?: () => void) {
    this.cancel(refs);
    const currentRun = ++this.runId;
    const { panel, pill, edge } = refs;

    if (prefersReducedMotion()) {
      clearStyles([panel, pill, edge], ['transform', 'opacity', 'borderRadius']);
      onDone?.();
      return;
    }

    const controls: AnimationPlaybackControls[] = [];
    panel.style.transformOrigin = '100% 100%';

    // 1) Panel folds down toward the bottom-right edge contact anchor.
    controls.push(
      animate(
        panel,
        {
          opacity: [1, 0],
          scale: [1, 0.22],
          x: [0, 10],
          y: [0, 6],
          borderRadius: ['8px', '28px'],
        },
        {
          opacity: { duration: 0.16, ease: EASE_OUT },
          default: { duration: 0.21, ease: EASE_OUT },
        },
      ),
    );

    // 2) Edge trace settles downward into the pill.
    if (edge) {
      edge.style.transformOrigin = '100% 100%';
      controls.push(
        animate(
          edge,
          { opacity: [0, 0.72, 0], scaleY: [0.75, 0.08] },
          { duration: 0.22, times: [0, 0.35, 1], ease: EASE_OUT },
        ),
      );
    }

    // 3) Floating pill springs leftward away from the right edge into its resting dock.
    if (pill) {
      pill.style.opacity = '0.72';
      pill.style.transform = `translate3d(${PILL_EDGE_TRAVEL}px, 0, 0) scale(0.84, 1.1)`;
      controls.push(
        animate(
          pill,
          { opacity: [0.72, 1] },
          { delay: 0.05, duration: 0.12, ease: 'easeOut' },
        ),
        animate(
          pill,
          {
            x: [PILL_EDGE_TRAVEL, 0],
            scaleX: [0.84, 1],
            scaleY: [1.1, 1],
          },
          {
            delay: 0.05,
            type: 'spring',
            stiffness: 380,
            damping: 23,
            mass: 0.85,
          },
        ),
      );
    }

    this.track(controls, currentRun, () => {
      clearStyles([panel, pill, edge], ['transform', 'opacity', 'borderRadius']);
      onDone?.();
    });
  }
}
