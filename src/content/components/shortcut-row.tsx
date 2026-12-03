import { For, type Component } from 'solid-js';
import { BookOpenCheckIcon, BugIcon, Code2Icon, GaugeIcon, LightbulbIcon, SparklesIcon } from 'lucide-solid';
import { shortcuts, type Shortcut } from '../../shared/prompt';

interface ShortcutRowProps {
  busy: boolean;
  compact: boolean;
  onSend: (text: string) => void;
}

const shortcutIcons: Record<Shortcut, Component<{ 'aria-hidden'?: boolean; class?: string }>> = {
  '分析思路': SparklesIcon,
  '给出提示': LightbulbIcon,
  '检查我的代码': BugIcon,
  '解释我的代码': BookOpenCheckIcon,
  '优化复杂度': GaugeIcon,
  '生成完整解法': Code2Icon,
};

export function ShortcutRow(props: ShortcutRowProps) {
  return <div class={`shortcut-row ${props.compact ? 'is-compact' : ''}`} role="region" aria-label="快捷操作">
    <For each={shortcuts}>{(item) => {
      const Icon = shortcutIcons[item];
      return <button type="button" disabled={props.busy} onClick={() => props.onSend(item)}>
        <Icon aria-hidden={true} class="shortcut-icon" />
        <span>{item}</span>
      </button>;
    }}</For>
  </div>;
}
