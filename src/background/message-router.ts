import { CHAT_PORT_NAME, type BackgroundEvent, type BackgroundRequest, type ChatPortRequest, type OperationFailure, type VersionCheckResponse } from '../shared/messages'
import { cancelChat, streamChat } from './chat-service'
import { applyCode, readEditorCode } from './editor-gateway'
import { testProviderKey } from './provider-client'

const RELEASES_API_URL = 'https://api.github.com/repos/Suvern/LeetCopilot/releases/latest'
const RELEASES_PAGE_URL = 'https://github.com/Suvern/LeetCopilot/releases'
const PACKAGE_API_URL = 'https://raw.githubusercontent.com/Suvern/LeetCopilot/main/package.json'
const CHROME_WEB_STORE_URL_PATTERN = /^https:\/\/chromewebstore\.google\.com\/detail\//
const VERSION_CACHE_KEY = 'leet-copilot:version-cache'
const VERSION_CACHE_TTL_MS = 6 * 60 * 60 * 1000
const LEETCODE_URL_PATTERN = /^https:\/\/leetcode\.cn(?:\/|$)/

export function isExtensionPageSender(sender: chrome.runtime.MessageSender | undefined) {
  if (!sender || sender.tab !== undefined) return false
  if (chrome.runtime?.id && sender.id && sender.id !== chrome.runtime.id) return false
  const extensionOrigin = typeof chrome.runtime?.getURL === 'function' ? chrome.runtime.getURL('') : ''
  return Boolean(extensionOrigin && typeof sender.url === 'string' && sender.url.startsWith(extensionOrigin))
}

export function isLeetCodeTabSender(sender: chrome.runtime.MessageSender | undefined) {
  if (!sender || sender.tab?.id === undefined) return false
  if (chrome.runtime?.id && sender.id && sender.id !== chrome.runtime.id) return false
  const senderUrl = sender.url ?? sender.tab.url
  return typeof senderUrl === 'string' && LEETCODE_URL_PATTERN.test(senderUrl)
}

export function isAuthorizedRequest(requestType: BackgroundRequest['type'], sender: chrome.runtime.MessageSender | undefined) {
  switch (requestType) {
    case 'test-key':
      return isExtensionPageSender(sender)
    case 'read-editor':
    case 'apply-code':
    case 'chat':
    case 'cancel':
      return isLeetCodeTabSender(sender)
    case 'check-version':
    case 'open-release':
      return isLeetCodeTabSender(sender) || isExtensionPageSender(sender)
  }
}

function trustedReleaseUrl(value: string | undefined) {
  if (!value) return RELEASES_PAGE_URL
  try {
    const url = new URL(value)
    const isGitHubRelease = url.protocol === 'https:' && url.hostname === 'github.com' && url.pathname.startsWith('/Suvern/LeetCopilot/releases')
    const isChromeWebStore = url.protocol === 'https:' && url.hostname === 'chromewebstore.google.com' && url.pathname.startsWith('/detail/')
    return isGitHubRelease || isChromeWebStore
      ? url.toString()
      : RELEASES_PAGE_URL
  } catch {
    return RELEASES_PAGE_URL
  }
}

function versionParts(value: string) {
  return value.replace(/^v/i, '').split(/[.+-]/, 3).map((part) => Number.parseInt(part, 10) || 0)
}

function isNewerVersion(latest: string, current: string) {
  const latestParts = versionParts(latest)
  const currentParts = versionParts(current)
  for (let index = 0; index < 3; index += 1) {
    if (latestParts[index] !== currentParts[index]) return latestParts[index] > currentParts[index]
  }
  return false
}

function isNormalInstall() {
  return chrome.management.getSelf().then((extension) => extension.installType === 'normal').catch(() => false)
}

async function getChromeWebStoreUrl() {
  try {
    const response = await fetch(PACKAGE_API_URL, { headers: { Accept: 'application/json' } })
    if (!response.ok) return undefined
    const packageJson = await response.json() as { chromeWebStoreUrl?: unknown }
    return typeof packageJson.chromeWebStoreUrl === 'string' && CHROME_WEB_STORE_URL_PATTERN.test(packageJson.chromeWebStoreUrl)
      ? packageJson.chromeWebStoreUrl
      : undefined
  } catch {
    return undefined
  }
}

async function readCachedVersionCheck(currentVersion: string): Promise<VersionCheckResponse | undefined> {
  try {
    const values = await chrome.storage.local.get(VERSION_CACHE_KEY)
    const cached = values[VERSION_CACHE_KEY] as { checkedAt?: number; currentVersion?: string; response?: VersionCheckResponse } | undefined
    if (!cached?.response || cached.currentVersion !== currentVersion || typeof cached.checkedAt !== 'number') return undefined
    if (Date.now() - cached.checkedAt > VERSION_CACHE_TTL_MS) return undefined
    return cached.response
  } catch {
    return undefined
  }
}

async function writeCachedVersionCheck(currentVersion: string, response: VersionCheckResponse) {
  try {
    await chrome.storage.local.set({ [VERSION_CACHE_KEY]: { checkedAt: Date.now(), currentVersion, response } })
  } catch {
    // Version cache is best-effort.
  }
}

export async function checkVersion(): Promise<VersionCheckResponse> {
  const currentVersion = chrome.runtime.getManifest().version

  if (await isNormalInstall()) {
    return { ok: true, updateAvailable: false, currentVersion }
  }

  const cached = await readCachedVersionCheck(currentVersion)
  if (cached) return cached

  try {
    const response = await fetch(RELEASES_API_URL, { headers: { Accept: 'application/vnd.github+json' } })
    if (!response.ok) return { ok: true, updateAvailable: false, currentVersion }
    const release = await response.json() as { tag_name?: unknown; html_url?: unknown; draft?: unknown; prerelease?: unknown }
    if (typeof release.tag_name !== 'string' || release.draft === true || release.prerelease === true) {
      return { ok: true, updateAvailable: false, currentVersion }
    }
    const latestVersion = release.tag_name
    const releaseUrl = typeof release.html_url === 'string' ? release.html_url : RELEASES_PAGE_URL
    const updateAvailable = isNewerVersion(latestVersion, currentVersion)
    if (!updateAvailable) {
      const result: VersionCheckResponse = { ok: true, updateAvailable: false, currentVersion, latestVersion, releaseUrl }
      await writeCachedVersionCheck(currentVersion, result)
      return result
    }
    const chromeWebStoreUrl = await getChromeWebStoreUrl()
    const result: VersionCheckResponse = {
      ok: true,
      updateAvailable: true,
      currentVersion,
      latestVersion,
      releaseUrl,
      updateUrl: chromeWebStoreUrl ?? releaseUrl,
      useChromeWebStore: Boolean(chromeWebStoreUrl),
    }
    await writeCachedVersionCheck(currentVersion, result)
    return result
  } catch {
    return { ok: true, updateAvailable: false, currentVersion }
  }
}

export function registerMessageRouter() {
  chrome.runtime.onMessage.addListener((request: BackgroundRequest, sender, sendResponse) => {
    if (!request || typeof request.type !== 'string' || !isAuthorizedRequest(request.type, sender)) {
      sendResponse({ ok: false, error: '未授权的请求来源。' })
      return false
    }
    void handleMessage(request, sender.tab?.id, sendResponse).catch((error) => {
      sendResponse({ ok: false, error: error instanceof Error ? error.message : '请求失败。' })
    })
    return true
  })

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== CHAT_PORT_NAME || !isLeetCodeTabSender(port.sender)) {
      port.disconnect()
      return
    }
    const tabId = port.sender?.tab?.id
    const activeRequests = new Set<string>()
    let disconnected = false

    const postEvent = async (event: BackgroundEvent) => {
      if (disconnected) return
      try {
        port.postMessage(event)
      } catch {
        disconnected = true
      }
    }

    port.onDisconnect.addListener(() => {
      disconnected = true
      for (const requestId of activeRequests) {
        cancelChat(requestId)
      }
      activeRequests.clear()
    })

    port.onMessage.addListener((message: ChatPortRequest) => {
      if (!message || typeof message.type !== 'string') return
      if (message.type === 'cancel') {
        cancelChat(message.requestId)
        activeRequests.delete(message.requestId)
        return
      }
      if (message.type === 'chat') {
        activeRequests.add(message.requestId)
        void streamChat(message, tabId, postEvent).finally(() => {
          activeRequests.delete(message.requestId)
        })
      }
    })
  })
}

async function handleMessage(request: BackgroundRequest, tabId: number | undefined, sendResponse: (response?: unknown) => void) {
  switch (request.type) {
    case 'cancel':
      cancelChat(request.requestId)
      sendResponse({ ok: true })
      return
    case 'check-version':
      sendResponse(await checkVersion())
      return
    case 'open-release':
      await chrome.tabs.create({ url: trustedReleaseUrl(request.url) })
      sendResponse({ ok: true })
      return
    case 'read-editor':
      sendResponse(await respond(() => readEditorCode(tabId), '无法读取代码编辑器。'))
      return
    case 'apply-code':
      sendResponse(await respond(() => applyCode(request.code, request.startLine, request.endLine, tabId, request.edits), '无法更新代码编辑器。'))
      return
    case 'test-key':
      sendResponse(await respond(() => testProviderKey(request.account), 'API Key 测试失败。'))
      return
    case 'chat':
      void streamChat(request, tabId)
      sendResponse({ ok: true })
      return
  }
}

async function respond<T>(operation: () => Promise<T>, fallback: string): Promise<T | OperationFailure> {
  try {
    return await operation()
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : fallback }
  }
}
