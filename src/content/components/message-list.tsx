import { Index, Show, createEffect } from 'solid-js';
import { ArrowDownIcon, CheckIcon, CopyIcon, PlayIcon } from 'lucide-solid';
import { extractCodeAction } from '../../shared/parse';
import { LeetCopilotLogo } from '../../shared/Logo';
import type { ChatMessage } from '../../shared/domain';
import type { PanelController } from '../panel-controller';
import { actionLabel, highlightCodeInto, markdown } from '../view-helpers';
import { ErrorPanel } from './error-panel';

interface MessageListProps {
  panel: PanelController;
}

function enhanceCodeBlocks(
  container: HTMLDivElement,
  messageId: string,
  onCopy: (text: string, feedbackId: string) => void,
) {
  const pres = [...container.querySelectorAll('pre')];
  pres.forEach((pre, index) => {
    if (pre.parentElement?.classList.contains('code-block')) return;
    const codeEl = pre.querySelector('code');
    const codeText = codeEl?.textContent ?? pre.textContent ?? '';
    const langMatch = codeEl?.className.match(/language-([\w+-]+)/i);
    const language = (langMatch?.[1] ?? 'code').replace(/leetcopilot-full/i, '').trim() || 'code';
    const copyKey = `${messageId}:code:${index}`;
    if (codeEl && codeText.length <= 16000) highlightCodeInto(codeEl, codeText, language);

    const wrapper = document.createElement('div');
    wrapper.className = 'code-block';
    wrapper.style.setProperty('--block-index', String(Math.min(index, 4)));

    const bar = document.createElement('div');
    bar.className = 'code-block-header';

    const langSpan = document.createElement('span');
    langSpan.className = 'code-block-lang';
    langSpan.textContent = language;

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'code-copy-btn';
    copyBtn.dataset.copyKey = copyKey;
    copyBtn.textContent = '复制代码';
    copyBtn.setAttribute('aria-label', `复制 ${language} 代码`);
    copyBtn.addEventListener('click', () => onCopy(codeText, copyKey));

    bar.append(langSpan, copyBtn);
    pre.parentNode?.insertBefore(wrapper, pre);
    wrapper.append(bar, pre);
  });
}

export function MessageList(props: MessageListProps) {
  const panel = props.panel;
  let wrapRef: HTMLDivElement | undefined;

  createEffect(() => {
    const activeCopy = panel.copiedId();
    if (!wrapRef) return;
    wrapRef.querySelectorAll<HTMLButtonElement>('.code-copy-btn').forEach((button) => {
      const isCopied = activeCopy !== null && button.dataset.copyKey === activeCopy;
      button.classList.toggle('is-copied', isCopied);
      button.textContent = isCopied ? '已复制 ✓' : '复制代码';
    });
  });

  const renderMessage = (message: () => ChatMessage, index: number) => {
    const action = () => extractCodeAction(message().content);
    const isStreamingCurrent = () => panel.busy() && index === panel.messages().length - 1 && message().role === 'assistant';
    const isCopied = () => panel.copiedId() === message().id;
    const isApplied = () => panel.appliedId() === message().id;

    return <article class={`message ${message().role} ${isStreamingCurrent() ? 'is-generating' : ''}`}>
      <div class="message-meta">
        <Show when={message().role === 'assistant'} fallback={<span class="message-label">你</span>}>
          <span class="message-author">
            <LeetCopilotLogo class="message-logo" />
            <span class="message-label">LeetCopilot</span>
          </span>
          <Show when={isStreamingCurrent()}>
            <span class="streaming-pill" aria-live="polite">
              <span class="streaming-dot" aria-hidden="true" />
              {panel.receivedToken() ? '正在输出' : '思考中'}
            </span>
          </Show>
        </Show>
      </div>
      <Show when={message().role === 'assistant'} fallback={<div class="user-bubble"><p>{message().content}</p></div>}>
        <div class={`assistant-body ${isStreamingCurrent() ? 'is-streaming-card' : ''}`}>
          <Show
            when={!(isStreamingCurrent() && !message().content)}
            fallback={
              <div class="thinking-skeleton" aria-live="polite">
                <div class="thinking-caption">正在分析题目与代码上下文…</div>
                <div class="skeleton-bars" aria-hidden="true">
                  <div class="skeleton-line is-long" />
                  <div class="skeleton-line is-mid" />
                  <div class="skeleton-line is-short" />
                </div>
              </div>
            }
          >
            <div
              class={`answer ${isStreamingCurrent() ? 'is-typing' : ''}`}
              ref={(el) => {
                createEffect(() => {
                  const content = message().content;
                  const streaming = isStreamingCurrent();
                  el.innerHTML = markdown(content);
                  if (!streaming) enhanceCodeBlocks(el, message().id, (text, key) => void panel.copy(text, key));
                });
              }}
            />
          </Show>
          <Show when={!isStreamingCurrent() ? action() : null}>{(currentAction) => (
            <div class="code-actions">
              <span class="code-kind">{actionLabel(currentAction())}</span>
              <button type="button" class={`apply-btn ${isApplied() ? 'is-applied' : ''}`} onClick={() => void panel.applyCode(currentAction(), message().id)} title={currentAction().kind === 'full' ? '使用此完整代码替换编辑器内容' : '按行号将局部修改应用到编辑器'}>
                <Show when={isApplied()} fallback={<PlayIcon aria-hidden="true" />}>
                  <CheckIcon aria-hidden="true" />
                </Show>
                <span>{isApplied() ? '已应用到编辑器' : '应用代码'}</span>
              </button>
            </div>
          )}</Show>
          <Show when={message().content && !isStreamingCurrent()}>
            <div class="message-footer">
              <button type="button" class={`copy ${isCopied() ? 'is-copied' : ''}`} onClick={() => void panel.copy(message().content, message().id)} title="复制回答">
                <Show when={isCopied()} fallback={<CopyIcon aria-hidden="true" />}>
                  <CheckIcon aria-hidden="true" />
                </Show>
                <span>{isCopied() ? '已复制' : '复制'}</span>
              </button>
            </div>
          </Show>
        </div>
      </Show>
    </article>;
  };

  const editorLineCount = () => {
    const code = panel.context().code.trim();
    return code ? code.split('\n').length : 0;
  };

  return <div class="conversation-wrap" ref={wrapRef}>
    <div class="conversation" ref={panel.setScrollArea} onScroll={panel.onConversationScroll}>
      <Show when={!panel.messages().length}>
        <div class="empty">
          <LeetCopilotLogo class="empty-icon" />
          <h2>从这道题开始</h2>
          <p>我已读取题目与当前编辑器上下文。你可以直接提问，或点击上方快捷操作。</p>
          <div class="empty-chips">
            <span class="context-chip">{panel.context().language}</span>
            <span class="context-chip">{editorLineCount() > 0 ? `已读取代码 · ${editorLineCount()} 行` : '编辑器为空'}</span>
            <span class="context-chip">{panel.providerLabel()}{panel.modelName() ? ` · ${panel.modelName()}` : ''}</span>
          </div>
        </div>
      </Show>
      <Index each={panel.messages()}>{renderMessage}</Index>
      <ErrorPanel panel={panel} />
    </div>
    <Show when={!panel.isAtBottom() && panel.messages().length > 0}>
      <button type="button" class="scroll-bottom-btn" onClick={panel.scrollToBottom} aria-label="回到底部" title="回到底部">
        <ArrowDownIcon aria-hidden="true" />
        <span>回到底部</span>
      </button>
    </Show>
  </div>;
}
