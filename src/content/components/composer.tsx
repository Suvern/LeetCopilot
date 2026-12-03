import { Show, createEffect } from 'solid-js';
import { SendHorizontalIcon, SquareIcon, Trash2Icon } from 'lucide-solid';
import type { PanelController } from '../panel-controller';

interface ComposerProps {
  panel: PanelController;
}

export function Composer(props: ComposerProps) {
  const panel = props.panel;
  let textareaRef: HTMLTextAreaElement | undefined;

  const syncHeight = () => {
    if (!textareaRef) return;
    textareaRef.style.height = 'auto';
    textareaRef.style.height = `${Math.min(160, Math.max(66, textareaRef.scrollHeight))}px`;
  };

  createEffect(() => {
    panel.draft();
    queueMicrotask(syncHeight);
  });

  return <form class="composer" onSubmit={(event) => { event.preventDefault(); void panel.send(); }}>
    <textarea
      ref={textareaRef}
      value={panel.draft()}
      onInput={(event) => {
        panel.setDraft(event.currentTarget.value);
        syncHeight();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          void panel.send();
        }
      }}
      placeholder="询问题目思路、检查代码或要求完整解法… (Shift+Enter 换行)"
      rows="3"
      disabled={panel.busy()}
    />
    <div class="composer-bar">
      <div class="composer-left">
        <Show when={!panel.busy()} fallback={<span class="generating-status" aria-live="polite"><span class="streaming-dot" aria-hidden="true" />正在生成…</span>}>
          <button
            type="button"
            class="clear"
            disabled={!panel.messages().length && !panel.error()}
            onClick={() => void panel.reset()}
            title="清空当前对话与错误消息 (Ctrl/Cmd + Shift + Backspace)"
            aria-label="清空当前对话与错误消息"
            aria-keyshortcuts="Control+Shift+Backspace"
          >
            <Trash2Icon aria-hidden="true" />
            <span>清空对话</span>
          </button>
        </Show>
      </div>
      <div class="composer-right">
        <Show when={panel.busy()} fallback={
          <button type="submit" class="send-btn" disabled={!panel.draft().trim()} aria-keyshortcuts="Enter" aria-label="发送 (Enter)">
            <SendHorizontalIcon aria-hidden="true" />
            <span>发送 (Enter)</span>
          </button>
        }>
          <button type="button" class="stop" onClick={panel.cancel}>
            <SquareIcon aria-hidden="true" />
            <span>停止</span>
          </button>
        </Show>
      </div>
    </div>
  </form>;
}
