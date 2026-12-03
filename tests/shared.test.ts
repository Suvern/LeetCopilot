import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'solid-js';
import { extractCodeAction, extractCodeBlock, normalizeLanguage, problemId, replaceLines } from '../src/shared/parse';
import { parseSseEvent, parseSseLine } from '../src/shared/stream';
import { buildKeyTestBody, buildStreamingBody, getProviderAdapter, normalizeAnthropicMessages } from '../src/shared/provider-protocol';
import { customEndpoint, getProviderPreset, PROVIDERS } from '../src/shared/providers';
import { streamAttempt, testProviderKey } from '../src/background/provider-client';
import { cancelChat, streamChat } from '../src/background/chat-service';
import { checkVersion, isAuthorizedRequest } from '../src/background/message-router';
import { redactSavedSecrets, redactSecrets, reportError } from '../src/background/diagnostics';
import { buildContext, shortcutInstruction, userPrompt } from '../src/shared/prompt';
import { getActiveAccount } from '../src/shared/settings';
import { migrateSettings } from '../src/shared/settings-migration';
import { getSettings, saveSettings } from '../src/shared/storage';
import { createSettingsController } from '../src/popup/settings-controller';
import type { ChatRequest } from '../src/shared/messages';
import type { ProblemContext } from '../src/shared/domain';

const problem: ProblemContext = { id: 'two-sum', title: '两数之和', difficulty: '简单', description: '找出目标和', examples: '示例', constraints: '限制', tags: [], language: 'Python', code: 'print(1)', url: 'https://leetcode.cn/problems/two-sum/' };
const chatRequest: ChatRequest = { type: 'chat', requestId: 'request-1', problem, messages: [] };
describe('shared helpers', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([['c', 'C'], ['cpp', 'C++'], ['JavaScript', 'JavaScript'], ['TypeScript', 'TypeScript'], ['python3', 'Python']])('normalizes %s', (input, expected) => expect(normalizeLanguage(input)).toBe(expected));
  it('extracts a stable problem id', () => expect(problemId(problem.url)).toBe('two-sum'));
  it('parses streaming content deltas', () => expect(parseSseLine('data: {"choices":[{"delta":{"content":"你好"}}]}')).toBe('你好'));
  it('parses streaming content after reasoning deltas', () => expect(parseSseLine('data: {"choices":[{"delta":{"reasoning_content":"分析中","content":""}}]}')).toBe(''));
  it('ignores non-data and done lines', () => { expect(parseSseLine('event: message')).toBeNull(); expect(parseSseLine('data: [DONE]')).toBeNull(); });
  it('distinguishes stream errors from malformed lines', () => {
    expect(parseSseEvent('{"error":{"message":"无效 Key"}}')).toEqual({ kind: 'error', details: '{\n  "message": "无效 Key"\n}' });
    expect(parseSseEvent('{malformed')).toEqual({ kind: 'ignore' });
  });
  it('builds provider request bodies without credentials', () => {
    expect(JSON.parse(buildKeyTestBody('qwen-plus'))).toMatchObject({ model: 'qwen-plus', stream: false, max_tokens: 1 });
    expect(JSON.parse(buildStreamingBody('deepseek-v4-flash', [{ role: 'system', content: '系统' }]))).toEqual({ model: 'deepseek-v4-flash', stream: true, messages: [{ role: 'system', content: '系统' }] });
  });
  it('registers providers with an explicit protocol and stable id', () => {
    expect(getProviderPreset('deepseek')).toMatchObject({ id: 'deepseek', protocol: 'openai-chat' });
    expect(PROVIDERS.qwen.protocol).toBe('openai-chat');
    expect(getProviderPreset('openai')).toMatchObject({ endpoint: 'https://api.openai.com/v1/chat/completions', defaultModel: 'gpt-4.1-mini' });
    expect(getProviderPreset('anthropic')).toMatchObject({ endpoint: 'https://api.anthropic.com/v1/messages', defaultModel: 'claude-sonnet-4-5-20250929', protocol: 'anthropic-messages' });
    expect(getProviderPreset('kimi-api')).toMatchObject({ label: 'Kimi', description: 'API', endpoint: 'https://api.moonshot.cn/v1/chat/completions' });
    expect(getProviderPreset('kimi-code-plan')).toMatchObject({ label: 'Kimi', description: 'Code Plan', endpoint: 'https://api.kimi.com/coding/v1/chat/completions', defaultModel: 'kimi-for-coding' });
    expect(getProviderPreset('minimax-cn-api')).toMatchObject({ label: 'MiniMax CN', description: 'API', endpoint: 'https://api.minimax.cn/v1/chat/completions', defaultModel: 'MiniMax-M3', apiKeysUrl: 'https://platform.minimaxi.com/user-center/basic-information/interface-key', protocol: 'openai-chat' });
    expect(getProviderPreset('minimax-cn-plan')).toMatchObject({ label: 'MiniMax CN', description: 'Token Plan', endpoint: 'https://api.minimax.cn/v1/chat/completions', defaultModel: 'MiniMax-M3', apiKeysUrl: 'https://platform.minimaxi.com/user-center/payment/token-plan', protocol: 'openai-chat' });
    expect(getProviderPreset('minimax-api')).toMatchObject({ label: 'MiniMax', description: 'API', endpoint: 'https://api.minimax.io/v1/chat/completions', defaultModel: 'MiniMax-M3', apiKeysUrl: 'https://platform.minimax.io/user-center/basic-information/interface-key', protocol: 'openai-chat' });
    expect(getProviderPreset('minimax-plan')).toMatchObject({ label: 'MiniMax', description: 'Token Plan', endpoint: 'https://api.minimax.io/v1/chat/completions', defaultModel: 'MiniMax-M3', apiKeysUrl: 'https://platform.minimax.io/user-center/payment/token-plan', protocol: 'openai-chat' });
    expect(getProviderPreset('zhipu')).toMatchObject({ label: '智谱 GLM（BigModel）', endpoint: 'https://open.bigmodel.cn/api/paas/v4/chat/completions', defaultModel: 'glm-5.3-flash' });
    expect(getProviderPreset('openrouter')).toMatchObject({ endpoint: 'https://openrouter.ai/api/v1/chat/completions', defaultModel: 'openai/gpt-4.1-mini' });
    expect(getProviderPreset('missing-provider')).toBeUndefined();
  });
  it('builds and parses OpenAI Chat adapter events', () => {
    const adapter = getProviderAdapter('openai-chat');
    expect(adapter).toBeDefined();
    expect(adapter?.buildHeaders('secret')).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer secret' });
    expect(adapter?.parseStreamEvent('{"choices":[{"delta":{"content":"hello"}}]}')).toEqual({ kind: 'delta', content: 'hello' });
    expect(adapter?.parseStreamEvent('[DONE]')).toEqual({ kind: 'done' });
    expect(adapter?.parseStreamEvent('{"error":{"message":"bad key"}}')).toEqual({ kind: 'error', details: '{\n  "message": "bad key"\n}' });
  });
  it('builds and parses Anthropic Messages adapter events', () => {
    const adapter = getProviderAdapter('anthropic-messages');
    expect(adapter?.buildHeaders('secret')).toEqual({ 'Content-Type': 'application/json', 'x-api-key': 'secret', 'anthropic-version': '2023-06-01' });
    expect(JSON.parse(adapter?.buildStreamingBody('claude-test', [
      { role: 'system', content: '系统提示' },
      { role: 'user', content: '你好' },
    ]) ?? '')).toEqual({ model: 'claude-test', max_tokens: 4096, stream: true, system: '系统提示', messages: [{ role: 'user', content: '你好' }] });
    expect(adapter?.parseStreamEvent('{"type":"content_block_delta","delta":{"type":"text_delta","text":"hello"}}')).toEqual({ kind: 'delta', content: 'hello' });
    expect(adapter?.parseStreamEvent('{"type":"message_stop"}')).toEqual({ kind: 'done' });
    expect(adapter?.parseStreamEvent('{"type":"error","error":{"message":"bad key"}}')).toEqual({ kind: 'error', details: '{\n  "message": "bad key"\n}' });
  });
  it('builds complete custom endpoints for both supported protocols', () => {
    expect(getProviderPreset('custom:openai', { providerId: 'custom:openai', apiKey: '', model: 'model', customName: 'Local', customBaseUrl: 'https://localhost:8080/v1', customProtocol: 'openai-chat' }))
      .toMatchObject({ endpoint: 'https://localhost:8080/v1/chat/completions', protocol: 'openai-chat' });
    expect(getProviderPreset('custom:anthropic', { providerId: 'custom:anthropic', apiKey: '', model: 'model', customName: 'Proxy', customBaseUrl: 'https://proxy.example.com/v1/', customProtocol: 'anthropic-messages' }))
      .toMatchObject({ endpoint: 'https://proxy.example.com/v1/messages', protocol: 'anthropic-messages' });
    expect(getProviderPreset('custom:invalid', { providerId: 'custom:invalid', apiKey: '', model: 'model', customBaseUrl: 'https://example.com/?key=secret', customProtocol: 'openai-chat' })).toBeUndefined();
  });
  it('does not fetch for an empty or unregistered provider key test', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(testProviderKey({ providerId: 'deepseek', apiKey: '  ', model: '' })).resolves.toEqual({ ok: false, error: '请先填写 API Key。' });
    await expect(testProviderKey({ providerId: 'missing-provider', apiKey: 'key', model: '' })).resolves.toEqual({ ok: false, error: '未注册或配置无效的 provider：missing-provider。' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('tests a custom OpenAI Chat endpoint through its generated endpoint and headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200, statusText: 'OK' }));
    vi.stubGlobal('fetch', fetchMock);
    const account = { providerId: 'custom:openai', apiKey: 'custom-key', model: 'local-model', customName: 'Local', customBaseUrl: 'https://localhost:8080/v1', customProtocol: 'openai-chat' } as const;

    await expect(testProviderKey(account)).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledWith('https://localhost:8080/v1/chat/completions', expect.objectContaining({
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer custom-key' },
      body: expect.stringContaining('local-model'),
    }));
  });
  it('streams a complete OpenAI Chat response through the active provider account', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"hello"}}]}\n\ndata: [DONE]\n\n'));
        controller.close();
      },
    }), { status: 200, statusText: 'OK' }));
    vi.stubGlobal('fetch', fetchMock);
    const config = getProviderPreset('openrouter')!;
    const deltas: string[] = [];

    await streamAttempt(chatRequest, { providerId: 'openrouter', apiKey: 'router-key', model: 'openai/gpt-4.1-mini' }, config, new AbortController(), async (text) => { deltas.push(text); });

    expect(deltas).toEqual(['hello']);
    expect(fetchMock).toHaveBeenCalledWith(config.endpoint, expect.objectContaining({
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer router-key' },
      body: expect.stringContaining('openai/gpt-4.1-mini'),
    }));
  });
  it('streams a complete Kimi Code Plan response through its isolated endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"plan"}}]}\n\ndata: [DONE]\n\n'));
        controller.close();
      },
    }), { status: 200, statusText: 'OK' }));
    vi.stubGlobal('fetch', fetchMock);
    const config = getProviderPreset('kimi-code-plan')!;
    const deltas: string[] = [];

    await streamAttempt(chatRequest, { providerId: 'kimi-code-plan', apiKey: 'plan-key', model: 'kimi-for-coding' }, config, new AbortController(), async (text) => { deltas.push(text); });

    expect(deltas).toEqual(['plan']);
    expect(fetchMock).toHaveBeenCalledWith('https://api.kimi.com/coding/v1/chat/completions', expect.objectContaining({
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer plan-key' },
      body: expect.stringContaining('kimi-for-coding'),
    }));
  });
  it('streams a complete MiniMax Token Plan response through the OpenAI Chat adapter', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"minimax"}}]}\n\ndata: [DONE]\n\n'));
        controller.close();
      },
    }), { status: 200, statusText: 'OK' }));
    vi.stubGlobal('fetch', fetchMock);
    const config = getProviderPreset('minimax-cn-plan')!;
    const deltas: string[] = [];

    await streamAttempt(chatRequest, { providerId: 'minimax-cn-plan', apiKey: 'plan-key', model: 'MiniMax-M3' }, config, new AbortController(), async (text) => { deltas.push(text); });

    expect(deltas).toEqual(['minimax']);
    expect(fetchMock).toHaveBeenCalledWith('https://api.minimax.cn/v1/chat/completions', expect.objectContaining({
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer plan-key' },
      body: expect.stringContaining('MiniMax-M3'),
    }));
  });
  it('preserves the provider diagnostic when an OpenAI Chat service returns an HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('denied', { status: 401, statusText: 'Unauthorized' })));
    const config = getProviderPreset('openai')!;

    await expect(streamAttempt(chatRequest, { providerId: 'openai', apiKey: 'openai-key', model: 'gpt-4.1-mini' }, config, new AbortController(), async () => {}))
      .rejects.toMatchObject({ diagnostic: { kind: 'http', status: 401, details: 'denied' } });
  });
  it('streams Anthropic and custom provider responses through their own protocol', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"claude"}}\n\ndata: {"type":"message_stop"}\n\n'));
        controller.close();
      },
    }), { status: 200, statusText: 'OK' }));
    vi.stubGlobal('fetch', fetchMock);
    const account = { providerId: 'custom:anthropic', apiKey: 'custom-key', model: 'claude-test', customName: 'Proxy', customBaseUrl: 'https://proxy.example.com/v1', customProtocol: 'anthropic-messages' } as const;
    const config = getProviderPreset(account.providerId, account)!;
    const deltas: string[] = [];

    await streamAttempt(chatRequest, account, config, new AbortController(), async (text) => { deltas.push(text); });

    expect(deltas).toEqual(['claude']);
    expect(fetchMock).toHaveBeenCalledWith('https://proxy.example.com/v1/messages', expect.objectContaining({
      headers: { 'Content-Type': 'application/json', 'x-api-key': 'custom-key', 'anthropic-version': '2023-06-01' },
      body: expect.stringContaining('claude-test'),
    }));
  });
  it('migrates v0.1.0 settings into the current shape', () => {
    expect(migrateSettings({ provider: 'qwen', apiKey: 'legacy-key' })).toMatchObject({ provider: 'qwen', apiKey: 'legacy-key', apiKeys: { qwen: 'legacy-key' } });
    expect(migrateSettings({ provider: 'deepseek', apiKeys: { qwen: 'qwen-key' } })).toMatchObject({ provider: 'deepseek', apiKey: '', apiKeys: { qwen: 'qwen-key' } });
  });
  it('creates isolated built-in accounts while migrating legacy settings', () => {
    const settings = migrateSettings({ provider: 'qwen', apiKey: 'qwen-key', model: 'qwen-custom' });
    expect(settings.schemaVersion).toBe(2);
    expect(settings.activeProviderId).toBe('qwen');
    expect(settings.accounts.qwen).toMatchObject({
      providerId: 'qwen',
      apiKey: 'qwen-key',
      model: 'qwen-custom',
    });
    expect(getActiveAccount(settings)).toMatchObject({ providerId: 'qwen', apiKey: 'qwen-key' });
  });
  it('creates separate default accounts for all built-in OpenAI Chat providers', () => {
    const settings = migrateSettings();
    expect(settings.accounts.openai).toMatchObject({ providerId: 'openai', model: 'gpt-4.1-mini' });
    expect(settings.accounts['kimi-api']).toMatchObject({ providerId: 'kimi-api', model: 'kimi-k2.7-code-highspeed' });
    expect(settings.accounts['kimi-code-plan']).toMatchObject({ providerId: 'kimi-code-plan', model: 'kimi-for-coding' });
    expect(settings.accounts['minimax-cn-api']).toMatchObject({ providerId: 'minimax-cn-api', model: 'MiniMax-M3' });
    expect(settings.accounts['minimax-cn-plan']).toMatchObject({ providerId: 'minimax-cn-plan', model: 'MiniMax-M3' });
    expect(settings.accounts['minimax-api']).toMatchObject({ providerId: 'minimax-api', model: 'MiniMax-M3' });
    expect(settings.accounts['minimax-plan']).toMatchObject({ providerId: 'minimax-plan', model: 'MiniMax-M3' });
    expect(settings.accounts.zhipu).toMatchObject({ providerId: 'zhipu', model: 'glm-5.3-flash' });
    expect(settings.accounts.openrouter).toMatchObject({ providerId: 'openrouter', model: 'openai/gpt-4.1-mini' });
  });
  it('keeps Kimi API and Code Plan accounts isolated when switching', async () => {
    const stored: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });
    const current = migrateSettings();
    await saveSettings({
      ...current,
      activeProviderId: 'kimi-api',
      apiKey: 'api-key',
      model: 'api-model',
      accounts: { ...current.accounts, 'kimi-api': { ...current.accounts['kimi-api'], apiKey: 'api-key', model: 'api-model' } },
    });
    const apiSettings = await getSettings();
    await saveSettings({
      ...apiSettings,
      activeProviderId: 'kimi-code-plan',
      apiKey: 'plan-key',
      model: 'plan-model',
      accounts: { ...apiSettings.accounts, 'kimi-code-plan': { ...apiSettings.accounts['kimi-code-plan'], apiKey: 'plan-key', model: 'plan-model' } },
    });
    const planSettings = await getSettings();
    expect(planSettings.accounts['kimi-api']).toMatchObject({ apiKey: 'api-key', model: 'api-model' });
    expect(planSettings.accounts['kimi-code-plan']).toMatchObject({ apiKey: 'plan-key', model: 'plan-model' });
  });
  it('keeps MiniMax regional and Token Plan accounts isolated when switching', async () => {
    const stored: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });
    const current = migrateSettings();
    await saveSettings({
      ...current,
      activeProviderId: 'minimax-cn-api',
      apiKey: 'cn-api-key',
      model: 'cn-model',
      accounts: { ...current.accounts, 'minimax-cn-api': { ...current.accounts['minimax-cn-api'], apiKey: 'cn-api-key', model: 'cn-model' } },
    });
    const apiSettings = await getSettings();
    await saveSettings({
      ...apiSettings,
      activeProviderId: 'minimax-plan',
      apiKey: 'global-plan-key',
      model: 'global-plan-model',
      accounts: { ...apiSettings.accounts, 'minimax-plan': { ...apiSettings.accounts['minimax-plan'], apiKey: 'global-plan-key', model: 'global-plan-model' } },
    });
    const planSettings = await getSettings();
    expect(planSettings.accounts['minimax-cn-api']).toMatchObject({ apiKey: 'cn-api-key', model: 'cn-model' });
    expect(planSettings.accounts['minimax-plan']).toMatchObject({ apiKey: 'global-plan-key', model: 'global-plan-model' });
  });
  it('ignores a completed Kimi API key test after switching to Code Plan', async () => {
    let resolveTest: ((value: { ok: true }) => void) | undefined;
    const testPromise = new Promise<{ ok: true }>((resolve) => { resolveTest = resolve; });
    const sendMessage = vi.fn().mockReturnValue(testPromise);
    const setStorage = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('chrome', {
      runtime: { sendMessage },
      storage: { local: { get: async () => ({}), set: setStorage } },
    });

    let controller!: ReturnType<typeof createSettingsController>;
    let dispose!: () => void;
    createRoot((rootDispose) => {
      controller = createSettingsController();
      controller.changeProvider('kimi-api');
      controller.update('apiKey', 'api-key');
      dispose = rootDispose;
    });
    const pending = controller.testAndSave();
    await Promise.resolve();
    controller.changeProvider('kimi-code-plan');
    resolveTest?.({ ok: true });
    await pending;

    expect(sendMessage).toHaveBeenCalledWith({ type: 'test-key', account: expect.objectContaining({ providerId: 'kimi-api', apiKey: 'api-key', model: 'kimi-k2.7-code-highspeed' }) });
    expect(setStorage).not.toHaveBeenCalled();
    expect(controller.status()).toEqual({ kind: 'idle', message: '' });
    dispose();
  });
  it('preserves custom and mode-specific accounts without making them legacy providers', () => {
    const settings = migrateSettings({
      provider: 'deepseek',
      activeProviderId: 'kimi-code-plan',
      accounts: {
        'kimi-code-plan': {
          providerId: 'kimi-code-plan',
          apiKey: 'code-key',
          model: 'kimi-for-coding',
        },
      },
    });
    expect(getActiveAccount(settings)).toMatchObject({
      providerId: 'kimi-code-plan',
      apiKey: 'code-key',
      model: 'kimi-for-coding',
    });
    expect(settings.provider).toBe('deepseek');
  });
  it('round-trips the new account fields while retaining legacy fields', async () => {
    const stored: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });

    const current = migrateSettings();
    const switchedSettings = {
      ...current,
      provider: 'qwen' as const,
      activeProviderId: 'qwen',
      apiKey: ' qwen-key ',
      model: ' qwen-custom ',
      accounts: { ...current.accounts, qwen: { ...current.accounts.qwen, apiKey: ' qwen-key ', model: ' qwen-custom ' } },
    };
    await saveSettings(switchedSettings);
    const settings = await getSettings();
    expect(settings.apiKey).toBe('qwen-key');
    expect(settings.apiKeys.qwen).toBe('qwen-key');
    expect(settings.activeProviderId).toBe('qwen');
    expect(settings.accounts.qwen).toMatchObject({ apiKey: 'qwen-key', model: 'qwen-custom' });
  });
  it('persists a Qwen selection made from the provider switcher', async () => {
    const stored: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });

    const current = migrateSettings();
    await saveSettings({
      ...current,
      activeProviderId: 'qwen',
      apiKey: 'qwen-key',
      model: 'qwen-plus',
      accounts: { ...current.accounts, qwen: { ...current.accounts.qwen, apiKey: 'qwen-key', model: 'qwen-plus' } },
    });

    const settings = await getSettings();
    expect(settings.activeProviderId).toBe('qwen');
    expect(settings.accounts.qwen).toMatchObject({ apiKey: 'qwen-key', model: 'qwen-plus' });
    expect(settings.apiKeys.qwen).toBe('qwen-key');
    expect(settings.accounts.deepseek).toMatchObject({ apiKey: '' });
  });
  it('keeps newly added provider accounts independent when saving the active account', async () => {
    const stored: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });
    const current = migrateSettings();
    await saveSettings({
      ...current,
      activeProviderId: 'kimi-api',
      apiKey: ' kimi-key ',
      model: ' kimi-custom ',
      accounts: { ...current.accounts, 'kimi-api': { ...current.accounts['kimi-api'], apiKey: ' kimi-key ', model: ' kimi-custom ' } },
    });

    const settings = await getSettings();
    expect(settings.activeProviderId).toBe('kimi-api');
    expect(getActiveAccount(settings)).toMatchObject({ apiKey: 'kimi-key', model: 'kimi-custom' });
    expect(settings.accounts.deepseek).toMatchObject({ apiKey: '', model: 'deepseek-v4-flash' });
  });
  it('saves an active custom provider without overwriting the legacy provider account', async () => {
    const stored: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });

    const settings = migrateSettings({
      activeProviderId: 'custom:local',
      accounts: {
        'custom:local': {
          providerId: 'custom:local',
          apiKey: ' custom-key ',
          model: 'custom-model',
        },
      },
    });
    await saveSettings(settings);
    const saved = stored['leet-copilot:settings'] as { activeProviderId: string; accounts: Record<string, { apiKey: string }> };
    expect(saved.activeProviderId).toBe('custom:local');
    expect(saved.accounts['custom:local']).toMatchObject({ apiKey: 'custom-key' });
    expect(saved.accounts.deepseek).toMatchObject({ apiKey: '' });
  });
  it('redacts every saved API Key without leaking a longer Key suffix', () => {
    const settings = migrateSettings({
      provider: 'deepseek',
      apiKey: 'legacy-key',
      apiKeys: { deepseek: 'legacy-key', qwen: 'shared-prefix' },
      accounts: {
        deepseek: { providerId: 'deepseek', apiKey: 'legacy-key', model: 'deepseek-v4-flash' },
        qwen: { providerId: 'qwen', apiKey: 'shared-prefix-long', model: 'qwen-plus' },
        'custom:private': { providerId: 'custom:private', apiKey: 'custom-key', model: 'private-model' },
      },
    });

    const redacted = redactSavedSecrets('legacy-key | shared-prefix | shared-prefix-long | custom-key', settings);

    expect(redacted).toBe('[已隐藏 API Key] | [已隐藏 API Key] | [已隐藏 API Key] | [已隐藏 API Key]');
  });
  it('redacts saved API Keys in error events and persisted error logs', async () => {
    const stored: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });
    const settings = migrateSettings({
      provider: 'deepseek',
      apiKey: 'legacy-key',
      apiKeys: { deepseek: 'legacy-key', qwen: 'shared-prefix' },
      accounts: {
        deepseek: { providerId: 'deepseek', apiKey: 'legacy-key', model: 'deepseek-v4-flash' },
        qwen: { providerId: 'qwen', apiKey: 'shared-prefix-long', model: 'qwen-plus' },
        'custom:private': { providerId: 'custom:private', apiKey: 'custom-key', model: 'private-model' },
      },
    });
    const send = vi.fn().mockResolvedValue(undefined);

    await reportError(settings, 'request-1', 7, {
      message: 'failed: legacy-key shared-prefix-long custom-key',
      kind: 'http',
      details: 'response: shared-prefix and custom-key',
      endpoint: 'https://example.com/?token=legacy-key',
      model: 'custom-key-model',
      statusText: 'denied shared-prefix-long',
    }, send);

    const storedLog = (stored['leet-copilot:error-logs'] as Array<Record<string, unknown>>)[0];
    const event = send.mock.calls[0][0] as { message: string };
    const serialized = JSON.stringify({ event, storedLog });
    for (const apiKey of ['legacy-key', 'shared-prefix', 'shared-prefix-long', 'custom-key']) {
      expect(serialized).not.toContain(apiKey);
    }
    expect(serialized).not.toContain('[已隐藏 API Key]-long');
  });
  it('creates, saves, and deletes a custom provider without affecting DeepSeek', async () => {
    const stored: Record<string, unknown> = {};
    const request = vi.fn().mockResolvedValue(true);
    const sendMessage = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('chrome', {
      permissions: { request },
      runtime: { sendMessage },
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });

    let controller!: ReturnType<typeof createSettingsController>;
    let dispose!: () => void;
    createRoot((rootDispose) => {
      controller = createSettingsController();
      controller.createCustomProvider();
      controller.update('customName', '本地代理');
      controller.update('customBaseUrl', 'https://proxy.example.com/v1');
      controller.update('model', 'local-model');
      controller.update('apiKey', 'custom-key');
      dispose = rootDispose;
    });
    const providerId = controller.settings().activeProviderId;
    await controller.testAndSave();

    expect(providerId).toMatch(/^custom:/);
    expect(request).toHaveBeenCalledWith({ origins: ['https://proxy.example.com/*'] });
    expect(sendMessage).toHaveBeenCalledWith({ type: 'test-key', account: expect.objectContaining({ providerId, customName: '本地代理', customProtocol: 'openai-chat' }) });
    expect((stored['leet-copilot:settings'] as { accounts: Record<string, unknown> }).accounts[providerId]).toBeDefined();
    controller.deleteCustomProvider();
    expect(controller.settings().activeProviderId).toBe('deepseek');
    expect(controller.settings().accounts[providerId]).toBeUndefined();
    expect(controller.settings().accounts.deepseek).toBeDefined();
    dispose();
  });
  it('rejects incomplete custom providers before requesting network access', async () => {
    const request = vi.fn();
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome', { permissions: { request }, runtime: { sendMessage }, storage: { local: { get: async () => ({}), set: vi.fn() } } });

    let controller!: ReturnType<typeof createSettingsController>;
    let dispose!: () => void;
    createRoot((rootDispose) => {
      controller = createSettingsController();
      controller.createCustomProvider();
      controller.update('customName', '坏地址');
      controller.update('customBaseUrl', 'https://proxy.example.com/?token=secret');
      controller.update('model', 'model');
      controller.update('apiKey', 'key');
      dispose = rootDispose;
    });
    await controller.testAndSave();

    expect(controller.status()).toEqual({ kind: 'error', message: 'Base URL 必须是有效的 HTTPS 地址（本地调试可使用 http://localhost），且不能包含查询参数或凭据。' });
    expect(request).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
    dispose();
  });
  it('restricts plaintext HTTP custom endpoints to loopback hosts and blocks metadata IPs', () => {
    expect(customEndpoint('http://localhost:11434/v1', 'openai-chat')).toBe('http://localhost:11434/v1/chat/completions');
    expect(customEndpoint('http://127.0.0.1:8080/v1', 'openai-chat')).toBe('http://127.0.0.1:8080/v1/chat/completions');
    expect(customEndpoint('http://remote.example.com/v1', 'openai-chat')).toBeUndefined();
    expect(customEndpoint('http://169.254.169.254/latest', 'openai-chat')).toBeUndefined();
    expect(customEndpoint('https://0.0.0.0/v1', 'openai-chat')).toBeUndefined();
    expect(customEndpoint('https://api.example.com/v1', 'openai-chat')).toBe('https://api.example.com/v1/chat/completions');
  });
  it('does not leak custom fields to root settings and retains empty-model custom drafts', () => {
    let controller!: ReturnType<typeof createSettingsController>;
    let dispose!: () => void;
    vi.stubGlobal('chrome', { storage: { local: { get: async () => ({}), set: vi.fn() } } });
    createRoot((rootDispose) => {
      controller = createSettingsController();
      controller.createCustomProvider();
      controller.update('customName', '草稿平台');
      controller.update('customBaseUrl', 'https://draft.example.com/v1');
      dispose = rootDispose;
    });
    const current = controller.settings() as unknown as Record<string, unknown>;
    expect(current.customName).toBeUndefined();
    expect(current.customBaseUrl).toBeUndefined();
    const migrated = migrateSettings({
      activeProviderId: controller.settings().activeProviderId,
      accounts: controller.settings().accounts,
    });
    expect(migrated.accounts[controller.settings().activeProviderId]).toMatchObject({
      customName: '草稿平台',
      customBaseUrl: 'https://draft.example.com/v1',
      model: '',
    });
    dispose();
  });
  it('enforces sender context authorization per message type', () => {
    vi.stubGlobal('chrome', { runtime: { id: 'ext-id', getURL: (path: string) => `chrome-extension://ext-id/${path}` } });
    const popupSender = { id: 'ext-id', url: 'chrome-extension://ext-id/src/popup/index.html' } as chrome.runtime.MessageSender;
    const leetcodeSender = { id: 'ext-id', tab: { id: 1, url: 'https://leetcode.cn/problems/two-sum/' } as chrome.tabs.Tab, url: 'https://leetcode.cn/problems/two-sum/' } as chrome.runtime.MessageSender;
    const otherTabSender = { id: 'ext-id', tab: { id: 2, url: 'https://evil.example.com/' } as chrome.tabs.Tab, url: 'https://evil.example.com/' } as chrome.runtime.MessageSender;

    expect(isAuthorizedRequest('test-key', popupSender)).toBe(true);
    expect(isAuthorizedRequest('test-key', leetcodeSender)).toBe(false);
    expect(isAuthorizedRequest('read-editor', leetcodeSender)).toBe(true);
    expect(isAuthorizedRequest('apply-code', leetcodeSender)).toBe(true);
    expect(isAuthorizedRequest('read-editor', popupSender)).toBe(false);
    expect(isAuthorizedRequest('chat', otherTabSender)).toBe(false);
    expect(isAuthorizedRequest('check-version', leetcodeSender)).toBe(true);
  });
  it('skips GitHub update checks for Chrome Web Store normal installs and caches sideloaded checks', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ tag_name: 'v0.1.0', html_url: 'https://github.com/Suvern/LeetCopilot/releases/tag/v0.1.0' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const stored: Record<string, unknown> = {};
    let installType = 'normal';
    vi.stubGlobal('chrome', {
      runtime: { getManifest: () => ({ version: '0.1.0' }) },
      management: { getSelf: async () => ({ installType }) },
      storage: {
        local: {
          get: async (key: string) => ({ [key]: stored[key] }),
          set: async (values: Record<string, unknown>) => Object.assign(stored, values),
        },
      },
    });

    await expect(checkVersion()).resolves.toEqual({ ok: true, updateAvailable: false, currentVersion: '0.1.0' });
    expect(fetchMock).not.toHaveBeenCalled();

    installType = 'development';
    await expect(checkVersion()).resolves.toMatchObject({ ok: true, updateAvailable: false, currentVersion: '0.1.0', latestVersion: 'v0.1.0' });
    await expect(checkVersion()).resolves.toMatchObject({ ok: true, updateAvailable: false, currentVersion: '0.1.0', latestVersion: 'v0.1.0' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('keeps untrusted problem context out of the system role and merges consecutive Anthropic user messages', async () => {
    expect(normalizeAnthropicMessages([
      { role: 'user', content: 'first' },
      { role: 'user', content: 'second' },
      { role: 'assistant', content: 'reply' },
    ])).toEqual([
      { role: 'user', content: 'first\n\nsecond' },
      { role: 'assistant', content: 'reply' },
    ]);

    const fetchMock = vi.fn().mockResolvedValue(new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n'));
        controller.close();
      },
    }), { status: 200, statusText: 'OK' }));
    vi.stubGlobal('fetch', fetchMock);
    const config = getProviderPreset('openai')!;
    await streamAttempt({
      ...chatRequest,
      messages: [{ id: 'u1', role: 'user', content: '提示', createdAt: 1 }],
    }, { providerId: 'openai', apiKey: 'key', model: 'gpt-4.1-mini' }, config, new AbortController(), async () => {});

    const payload = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string) as { messages: Array<{ role: string; content: string }> };
    expect(payload.messages[0].role).toBe('system');
    expect(payload.messages[0].content).not.toContain('找出目标和');
    expect(payload.messages[1].role).toBe('user');
    expect(payload.messages[1].content).toContain('找出目标和');
    expect(payload.messages[2].role).toBe('assistant');
    expect(payload.messages[3].role).toBe('user');
  });
  it('cancels streamChat even if cancelChat arrives while settings are loading', async () => {
    let resolveStorage: ((value: Record<string, unknown>) => void) | undefined;
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: () => new Promise<Record<string, unknown>>((resolve) => { resolveStorage = resolve; }),
        },
      },
    });
    const sendEvent = vi.fn();
    const pending = streamChat({ ...chatRequest, requestId: 'race-1' }, 1, sendEvent);
    cancelChat('race-1');
    resolveStorage?.({ 'leet-copilot:settings': { activeProviderId: 'deepseek', accounts: { deepseek: { providerId: 'deepseek', apiKey: 'k', model: 'm' } } } });
    await pending;
    expect(fetchMock).not.toHaveBeenCalled();
    expect(sendEvent).not.toHaveBeenCalled();
  });
  it('redacts both raw and URL-encoded API keys', () => {
    expect(redactSecrets('token=abc+123/xyz and abc%2B123%2Fxyz', 'abc+123/xyz')).toBe('token=[已隐藏 API Key] and [已隐藏 API Key]');
  });
  it('includes problem context in user prompts', () => expect(userPrompt(problem, '分析')).toContain('当前代码'));
  it('uses the selected language in context', () => expect(buildContext(problem)).toContain('语言：Python'));
  it('escapes nested triple backticks in buildContext fences', () => {
    const context = buildContext({ ...problem, code: 'const x = "```";' });
    expect(context).toContain('````Python');
  });
  it('keeps analysis shortcuts code-free', () => {
    const instruction = shortcutInstruction('分析思路');
    expect(instruction).toContain('不要给出任何代码');
    expect(instruction).toContain('伪代码');
  });
  it('keeps hint shortcuts code-free', () => {
    const instruction = shortcutInstruction('给出提示');
    expect(instruction).toContain('不要给出完整算法');
    expect(instruction).toContain('不要给出任何代码');
  });
  it('only allows a full program for the full-solution shortcut', () => {
    expect(shortcutInstruction('优化复杂度')).toContain('不要输出完整程序');
    expect(shortcutInstruction('生成完整解法')).toContain('完整可提交的解法');
  });
  it('selects an implementation block over a formula block', () => expect(extractCodeBlock('公式：\n```text\nmissing(i) = arr[i] - i - 1\n```\n实现：\n```typescript\nfunction solve() { return 1; }\n```')).toContain('function solve'));
  it('keeps the first complete implementation when an answer includes alternatives', () => expect(extractCodeBlock('```typescript\nfunction binarySearch() {\n  while (true) return 1;\n}\n```\n```typescript\nfunction linear() { return 1; }\n```')).toContain('binarySearch'));
  it('extracts a full-code action', () => expect(extractCodeAction('```typescript leetcopilot-full\nconst answer = 42;\n```')).toEqual({ kind: 'full', code: 'const answer = 42;' }));
  it('does not misclassify full code preceded by a prose line reference as a single-line patch', () => {
    const answer = '第 10 行边界判断有误，完整修复代码如下：\n```typescript\nfunction solve() {\n  return 42;\n}\n```';
    expect(extractCodeAction(answer)).toEqual({ kind: 'full', code: 'function solve() {\n  return 42;\n}' });
  });
  it('extracts a line patch from a unified diff', () => expect(extractCodeAction('```diff\n@@ -2,2 +2,2 @@\n old line\n-old value\n+new value\n```')).toEqual({ kind: 'patch', startLine: 2, endLine: 3, code: 'old line\nnew value' }));
  it('extracts pure-insertion and multi-hunk unified diffs', () => {
    expect(extractCodeAction('```diff\n@@ -5,0 +6,2 @@\n+const a = 1;\n+const b = 2;\n```')).toEqual({
      kind: 'patch',
      startLine: 6,
      endLine: 6,
      code: 'const a = 1;\nconst b = 2;',
      edits: [{ startLine: 6, endLine: 5, code: 'const a = 1;\nconst b = 2;' }],
    });
    expect(extractCodeAction('```diff\n@@ -1,1 +1,1 @@\n-old1\n+new1\n@@ -5,1 +5,1 @@\n-old5\n+new5\n```')).toEqual({
      kind: 'patch',
      startLine: 1,
      endLine: 1,
      code: 'new1\nnew5',
      edits: [
        { startLine: 1, endLine: 1, code: 'new1', expectedOldLines: ['old1'] },
        { startLine: 5, endLine: 5, code: 'new5', expectedOldLines: ['old5'] },
      ],
    });
  });
  it('extracts a single-line patch from an explicitly numbered code block', () => expect(extractCodeAction('修改第 5 行：\n```typescript\nreturn answer;\n```')).toEqual({ kind: 'patch', startLine: 5, endLine: 5, code: 'return answer;' }));
  it('rejects an ambiguous partial block', () => expect(extractCodeAction('```typescript patch\nreturn answer;\n```')).toBeNull());
  it('replaces only the requested lines', () => expect(replaceLines('one\ntwo\nthree\nfour', 2, 3, 'new\nlines')).toBe('one\nnew\nlines\nfour'));
});
