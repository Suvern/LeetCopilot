import { animate, type AnimationPlaybackControls } from 'motion';
import { PILL_EDGE_TRAVEL } from './layout';

export interface MotionRefs {
  panel: HTMLElement;
  pill?: HTMLElement;
}

export interface ExpandCallbacks {
  onEdgeImpact: () => void;
  onDone: () => void;
}

export interface CollapseCallbacks {
  onFolded: () => void;
  onDone: () => void;
}

const EASE_SLIDE_IN: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EASE_SLIDE_OUT: [number, number, number, number] = [0.32, 0.72, 0, 1];
const EASE_PILL_RETRACT: [number, number, number, number] = [0.32, 0, 0.2, 1];
const PILL_OFFSCREEN_X = PILL_EDGE_TRAVEL + 68;

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function clearStyles(elements: Array<HTMLElement | undefined>, props: Array<'transform' | 'opacity'>) {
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
    clearStyles([refs?.panel, refs?.pill], ['transform', 'opacity']);
  }

  private awaitControls(controls: AnimationPlaybackControls[], runId: number, onFinish: () => void) {
    this.activeControls = controls;
    void Promise.all(controls.map((c) => c.finished.catch(() => undefined))).then(() => {
      if (this.runId !== runId) return;
      this.activeControls = [];
      onFinish();
    });
  }

  playExpand(refs: MotionRefs, callbacks: ExpandCallbacks) {
    this.cancel(refs);
    const currentRun = ++this.runId;
    const { panel, pill } = refs;

    if (prefersReducedMotion()) {
      callbacks.onEdgeImpact();
      const fade = animate(panel, { opacity: [0, 1] }, { duration: 0.14, ease: EASE_SLIDE_IN });
      this.awaitControls([fade], currentRun, () => {
        clearStyles([panel], ['opacity']);
        callbacks.onDone();
      });
      return;
    }

    const startStage2 = () => {
      if (this.runId !== currentRun) return;
      callbacks.onEdgeImpact();

      const travelX = Math.max(360, panel.offsetWidth || 408) + 20;
      panel.style.transform = `translate3d(${travelX}px, 0, 0)`;
      panel.style.opacity = '0.96';

      const slideIn = animate(
        panel,
        {
          x: [travelX, 0],
          opacity: [0.96, 1],
        },
        { duration: 0.32, ease: EASE_SLIDE_IN },
      );

      this.awaitControls([slideIn], currentRun, () => {
        clearStyles([panel, pill], ['transform', 'opacity']);
        callbacks.onDone();
      });
    };

    if (!pill) {
      startStage2();
      return;
    }

    // Stage 1: Capsule glides right to touch the edge, then slips off cleanly out of view.
    const stage1 = animate(
      pill,
      {
        x: [0, PILL_EDGE_TRAVEL, PILL_OFFSCREEN_X],
        opacity: [1, 1, 0],
      },
      { duration: 0.18, times: [0, 0.45, 1], ease: EASE_PILL_RETRACT },
    );

    this.awaitControls([stage1], currentRun, startStage2);
  }

  playCollapse(refs: MotionRefs, callbacks: CollapseCallbacks) {
    this.cancel(refs);
    const currentRun = ++this.runId;
    const { panel, pill } = refs;

    if (prefersReducedMotion()) {
      clearStyles([panel, pill], ['transform', 'opacity']);
      callbacks.onDone();
      return;
    }

    const travelX = Math.max(360, panel.offsetWidth || 408) + 20;
    const stage1Controls: AnimationPlaybackControls[] = [
      animate(
        panel,
        {
          x: [0, travelX],
          opacity: [1, 0.92],
        },
        { duration: 0.26, ease: EASE_SLIDE_OUT },
      ),
    ];

    if (pill) {
      pill.style.transform = `translate3d(${PILL_OFFSCREEN_X}px, 0, 0)`;
      pill.style.opacity = '0.01';
    }

    // Stage 2: Once the panel has slid off the right edge, slide the capsule back in.
    this.awaitControls(stage1Controls, currentRun, () => {
      clearStyles([panel], ['transform', 'opacity']);
      callbacks.onFolded();
      if (!pill) {
        callbacks.onDone();
        return;
      }

      const pillReturn = animate(
        pill,
        {
          x: [PILL_OFFSCREEN_X, 0],
          opacity: [0.2, 1],
        },
        { duration: 0.24, ease: EASE_SLIDE_IN },
      );

      this.awaitControls([pillReturn], currentRun, () => {
        clearStyles([pill], ['transform', 'opacity']);
        callbacks.onDone();
      });
    });
  }
}
