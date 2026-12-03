import { Field } from '@ark-ui/solid/field';
import { PasswordInput } from '@ark-ui/solid/password-input';
import { Select, createListCollection } from '@ark-ui/solid/select';
import { Switch } from '@ark-ui/solid/switch';
import { CheckIcon, ChevronDownIcon, ExternalLinkIcon, EyeIcon, EyeOffIcon, KeyRoundIcon, LaptopIcon, MoonIcon, PlusIcon, Settings2Icon, ShieldCheckIcon, SunIcon, Trash2Icon } from 'lucide-solid';
import { createMemo, For, Show } from 'solid-js';
import { Portal } from 'solid-js/web';
import { LeetCopilotLogo } from '../shared/Logo';
import type { Provider, Theme } from '../shared/domain';
import { createSettingsController } from './settings-controller';
import './style.less';

const THEME_OPTIONS: Array<{ value: Theme | 'auto'; label: string; icon: 'auto' | 'light' | 'dark' }> = [
  { value: 'auto', label: '跟随系统', icon: 'auto' },
  { value: 'light', label: '浅色', icon: 'light' },
  { value: 'dark', label: '深色', icon: 'dark' },
];

export function SettingsApp() {
  const controller = createSettingsController();
  const settings = controller.settings;
  const provider = controller.provider;
  const providerCollection = createMemo(() => createListCollection({ items: controller.providerOptions() }));
  const version = typeof chrome !== 'undefined' && chrome.runtime?.getManifest ? chrome.runtime.getManifest().version : '0.1.0';

  return <main class="popup-shell" data-theme={settings().theme}>
    <header class="popup-header">
      <div class="brand-lockup">
        <div class="brand-mark"><LeetCopilotLogo class="brand-logo" /></div>
        <div>
          <p class="eyebrow">LEETCODE ASSISTANT</p>
          <h1>LeetCopilot</h1>
        </div>
      </div>
      <div class={`status-badge ${controller.activeConfigured() ? 'is-ready' : 'is-pending'}`}>
        <span class="status-dot" aria-hidden="true" />
        <span>{controller.activeConfigured() ? `${provider().label} 就绪` : '待配置 Key'}</span>
      </div>
    </header>

    <div class="settings-form">
      <section class="settings-section" aria-labelledby="provider-heading">
        <div class="section-header-row">
          <div class="section-heading">
            <KeyRoundIcon aria-hidden="true" />
            <div>
              <h2 id="provider-heading">模型连接</h2>
              <p>选择平台并验证 API Key 连通性</p>
            </div>
          </div>
          <Show when={controller.configuredCount() > 0}>
            <span class="count-pill">{controller.configuredCount()} 已配置</span>
          </Show>
        </div>

        <Select.Root
          class="select-root"
          collection={providerCollection()}
          value={[settings().activeProviderId]}
          onValueChange={(details) => {
            const value = details.value[0] as Provider | undefined;
            if (value) controller.changeProvider(value);
          }}
        >
          <div class="field-label-row">
            <Select.Label class="field-label">AI 平台</Select.Label>
            <div class="provider-actions">
              <button class="custom-provider-add" type="button" onClick={controller.createCustomProvider}>
                <PlusIcon aria-hidden="true" />添加自定义
              </button>
              <Show when={settings().activeProviderId.startsWith('custom:')}>
                <button class="custom-provider-delete" type="button" title="删除自定义平台" aria-label="删除自定义平台" onClick={controller.deleteCustomProvider}>
                  <Trash2Icon aria-hidden="true" />
                </button>
              </Show>
            </div>
          </div>
          <Select.Control class="select-control">
            <Select.Trigger class="select-trigger" aria-label="AI 平台">
              <span class="select-value-wrap">
                <Show when={Boolean(settings().accounts[settings().activeProviderId]?.apiKey.trim())}>
                  <span class="configured-dot" title="已填写 API Key" aria-hidden="true" />
                </Show>
                <Select.ValueText class="select-value" placeholder="选择平台" />
              </span>
              <Select.Indicator class="select-indicator"><ChevronDownIcon /></Select.Indicator>
            </Select.Trigger>
          </Select.Control>
          <Portal>
            <Select.Positioner class="select-positioner">
              <Select.Content class="select-content" data-theme={settings().theme}>
                <For each={providerCollection().items}>{(item) => (
                  <Select.Item class="select-item" item={item}>
                    <Select.ItemText>
                      <span class="provider-option-label">
                        {item.label}
                        <Show when={item.description}><small>{item.description}</small></Show>
                      </span>
                    </Select.ItemText>
                    <Show when={Boolean(settings().accounts[item.value as Provider]?.apiKey.trim())}>
                      <CheckIcon class="provider-configured" aria-label="已配置 API Key" />
                    </Show>
                  </Select.Item>
                )}</For>
              </Select.Content>
            </Select.Positioner>
          </Portal>
          <Select.HiddenSelect />
        </Select.Root>

        <Show when={settings().activeProviderId.startsWith('custom:')}>
          <div class="custom-provider-fields">
            <Field.Root class="field-root">
              <Field.Label class="field-label">平台名称</Field.Label>
              <input class="text-input" value={settings().accounts[settings().activeProviderId]?.customName ?? ''} onInput={(event) => controller.update('customName', event.currentTarget.value)} placeholder="例如：公司模型服务" />
            </Field.Root>
            <Field.Root class="field-root">
              <Field.Label class="field-label">Base URL</Field.Label>
              <input class="text-input" value={settings().accounts[settings().activeProviderId]?.customBaseUrl ?? ''} onInput={(event) => controller.update('customBaseUrl', event.currentTarget.value)} placeholder="https://api.example.com/v1" />
            </Field.Root>
            <Field.Root class="field-root">
              <Field.Label class="field-label">接口形式</Field.Label>
              <div class="select-native-wrap">
                <select class="text-input protocol-select" value={settings().accounts[settings().activeProviderId]?.customProtocol ?? 'openai-chat'} onChange={(event) => controller.update('customProtocol', event.currentTarget.value)}>
                  <option value="openai-chat">OpenAI Chat Completions</option>
                  <option value="anthropic-messages">Anthropic Messages</option>
                </select>
                <ChevronDownIcon class="select-native-chevron" aria-hidden="true" />
              </div>
            </Field.Root>
          </div>
        </Show>

        <PasswordInput.Root class="password-root" autoComplete="new-password">
          <div class="field-label-row">
            <PasswordInput.Label class="field-label">{provider().label} API Key</PasswordInput.Label>
            <Show when={provider().apiKeysUrl}>
              <button class="api-key-link" type="button" onClick={controller.openApiKeys}>
                获取 Key <ExternalLinkIcon aria-hidden="true" />
              </button>
            </Show>
          </div>
          <PasswordInput.Control class="password-control">
            <PasswordInput.Input class="text-input password-input" aria-label={`${provider().label} API Key`} value={settings().apiKey} onInput={(event) => controller.update('apiKey', event.currentTarget.value)} placeholder="粘贴 API Key" />
            <PasswordInput.VisibilityTrigger class="visibility-trigger" title="显示或隐藏 API Key">
              <PasswordInput.Indicator fallback={<EyeOffIcon />}><EyeIcon /></PasswordInput.Indicator>
            </PasswordInput.VisibilityTrigger>
          </PasswordInput.Control>
        </PasswordInput.Root>

        <Field.Root class="field-root">
          <Field.Label class="field-label">模型名称</Field.Label>
          <input class="text-input" value={settings().model} onInput={(event) => controller.update('model', event.currentTarget.value)} placeholder={provider().defaultModel} />
        </Field.Root>

        <div class="connection-footer">
          <Show
            when={controller.status().message}
            fallback={
              <Show when={controller.dirty()}>
                <span class="connection-status dirty">配置已修改，测试成功后保存</span>
              </Show>
            }
          >
            <span class={`connection-status ${controller.status().kind}`} role={controller.status().kind === 'error' ? 'alert' : 'status'}>{controller.status().message}</span>
          </Show>
          <button class="save-button" type="button" onClick={() => void controller.testAndSave()} disabled={controller.status().kind === 'testing'}>
            {controller.status().kind === 'testing' ? '测试中…' : '测试并保存'}
          </button>
        </div>
      </section>

      <section class="settings-section preferences" aria-labelledby="preferences-heading">
        <div class="section-heading">
          <Settings2Icon aria-hidden="true" />
          <div>
            <h2 id="preferences-heading">界面与页面集成</h2>
            <p>修改后立即同步到当前 LeetCode 页面</p>
          </div>
        </div>

        <div class="theme-field">
          <span class="field-label">外观主题</span>
          <div class="segmented-control" role="radiogroup" aria-label="外观主题">
            <For each={THEME_OPTIONS}>{(option) => (
              <button
                type="button"
                role="radio"
                aria-checked={settings().theme === option.value}
                class={`segmented-item ${settings().theme === option.value ? 'is-active' : ''}`}
                onClick={() => controller.setThemeMode(option.value)}
              >
                <Show when={option.icon === 'auto'}><LaptopIcon aria-hidden="true" /></Show>
                <Show when={option.icon === 'light'}><SunIcon aria-hidden="true" /></Show>
                <Show when={option.icon === 'dark'}><MoonIcon aria-hidden="true" /></Show>
                <span>{option.label}</span>
              </button>
            )}</For>
          </div>
        </div>

        <Switch.Root class="native-switch" checked={settings().hideNativeLeet} onCheckedChange={(details) => controller.changeHideNativeLeet(details.checked)}>
          <div class="switch-copy">
            <Switch.Label class="switch-label">隐藏原生 Leet 面板</Switch.Label>
            <span class="switch-description">在 LeetCode 页面内仅保留 LeetCopilot 助手</span>
          </div>
          <Switch.Control class="switch-control"><Switch.Thumb class="switch-thumb" /></Switch.Control>
          <Switch.HiddenInput />
        </Switch.Root>
      </section>

      <footer class="popup-footer">
        <span class="privacy-note"><ShieldCheckIcon aria-hidden="true" />Key 仅保存在本地扩展存储中</span>
        <span class="version-tag">v{version}</span>
      </footer>
    </div>
  </main>;
}
