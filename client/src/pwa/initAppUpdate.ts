/// <reference types="vite-plugin-pwa/client" />
import { registerSW } from 'virtual:pwa-register'
import { getAppRouteZone } from '../utils/appRouteZones'

export type AppUpdateState = {
  needRefresh: boolean
  offlineReady: boolean
}

const listeners = new Set<(state: AppUpdateState) => void>()

let state: AppUpdateState = { needRefresh: false, offlineReady: false }
let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined
let pendingRefresh = false
let dismissUntil = 0
let hiddenAt = 0
let lastActivity = Date.now()
let isApplying = false
let updateChannel: BroadcastChannel | undefined
let versionPollStarted = false
let swRegistration: ServiceWorkerRegistration | undefined

const DISMISS_KEY = 'appUpdateDismissUntil'
const CHUNK_RELOAD_KEY = 'appChunkReloadAttempt'
const POST_UPDATE_PATH_KEY = 'appPostUpdatePath'
const UPDATE_APPLIED_KEY = 'appUpdateAppliedAt'
const UPDATE_CHANNEL = 'app-update'
const SW_CHECK_INTERVAL_MS = 4 * 60 * 1000
const VERSION_POLL_INTERVAL_MS = 60 * 1000
const CONTROLLER_CHANGE_TIMEOUT_MS = 4_000
const WAITING_WORKER_TIMEOUT_MS = 8_000
/** Suppress re-showing the banner right after Update while the new SW settles. */
const POST_UPDATE_GRACE_MS = 20_000

/** Consume a deep-link restored after Update bounced through a CDN-safe shell. */
export function consumePostUpdatePath(): string | null {
  const path = sessionStorage.getItem(POST_UPDATE_PATH_KEY)
  if (!path) return null
  sessionStorage.removeItem(POST_UPDATE_PATH_KEY)
  return path
}

/**
 * Nested CRM URLs often lack a static index.html on the CDN, so a hard reload
 * returns the marketing 404. Bounce via the top-level shell and restore after boot.
 */
function resolveUpdateReloadTarget(): string {
  const { pathname, search, hash } = window.location
  const full = `${pathname}${search}${hash}`

  // Booking/QR shells are generated per slug — reload in place.
  if (
    pathname.startsWith('/online-booking/') ||
    pathname.startsWith('/booking-widget/') ||
    pathname.startsWith('/qr-login/')
  ) {
    return full
  }

  const parts = pathname.split('/').filter(Boolean)
  if (parts.length <= 1) return full

  sessionStorage.setItem(POST_UPDATE_PATH_KEY, full)
  return `/${parts[0]}`
}

function readDismissUntil(): number {
  const raw = sessionStorage.getItem(DISMISS_KEY)
  if (!raw) return 0
  const n = Number(raw)
  return Number.isFinite(n) ? n : 0
}

function persistDismissUntil(until: number) {
  dismissUntil = until
  if (until > Date.now()) {
    sessionStorage.setItem(DISMISS_KEY, String(until))
  } else {
    sessionStorage.removeItem(DISMISS_KEY)
  }
}

function emit() {
  const snapshot = { ...state }
  listeners.forEach((listener) => listener(snapshot))
}

export function subscribeAppUpdate(listener: (state: AppUpdateState) => void) {
  listeners.add(listener)
  listener({ ...state })
  return () => listeners.delete(listener)
}

export function isUpdateBannerAllowed(pathname = window.location.pathname): boolean {
  const zone = getAppRouteZone(pathname)
  return zone === 'admin-app' || zone === 'master'
}

export function isUpdateBannerVisible(pathname = window.location.pathname): boolean {
  return (
    isUpdateBannerAllowed(pathname) &&
    state.needRefresh &&
    Date.now() >= dismissUntil
  )
}

export function dismissUpdatePrompt(minutes = 30) {
  persistDismissUntil(Date.now() + minutes * 60 * 1000)
  emit()
}

function acknowledgeCurrentBuild() {
  clearUpdateAppliedMarker()
  clearUpdateAvailable()
}

function clearUpdateAvailable() {
  pendingRefresh = false
  if (!state.needRefresh) return
  state = { ...state, needRefresh: false }
  emit()
}

async function fetchRemoteBuildId(): Promise<string | undefined> {
  try {
    const response = await fetch(`/version.json?_=${Date.now()}`, { cache: 'no-store' })
    if (!response.ok) return undefined
    const data = (await response.json()) as { buildId?: string }
    return data?.buildId
  } catch {
    return undefined
  }
}

function isLocalBuildCurrent(remoteBuildId: string | undefined): boolean {
  const localBuildId = import.meta.env.VITE_APP_BUILD_ID
  return !!(remoteBuildId && localBuildId && remoteBuildId === localBuildId)
}

function readUpdateAppliedAt(): number {
  const raw = sessionStorage.getItem(UPDATE_APPLIED_KEY)
  if (!raw) return 0
  const n = Number(raw)
  return Number.isFinite(n) ? n : 0
}

function isWithinPostUpdateGrace(): boolean {
  const appliedAt = readUpdateAppliedAt()
  return appliedAt > 0 && Date.now() - appliedAt < POST_UPDATE_GRACE_MS
}

function clearUpdateAppliedMarker() {
  sessionStorage.removeItem(UPDATE_APPLIED_KEY)
}

function waitForControllerChange(timeoutMs: number): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    return Promise.resolve()
  }

  return new Promise((resolve) => {
    const timer = window.setTimeout(() => {
      navigator.serviceWorker.removeEventListener('controllerchange', onChange)
      resolve()
    }, timeoutMs)

    const onChange = () => {
      window.clearTimeout(timer)
      navigator.serviceWorker.removeEventListener('controllerchange', onChange)
      resolve()
    }

    navigator.serviceWorker.addEventListener('controllerchange', onChange)
  })
}

/**
 * version.json can flag an update before the new SW reaches `waiting`.
 * Reloading without a waiting worker keeps the old build — and the banner returns.
 */
function waitForWaitingWorker(
  registration: ServiceWorkerRegistration,
  timeoutMs: number
): Promise<ServiceWorker | undefined> {
  if (registration.waiting) {
    return Promise.resolve(registration.waiting)
  }

  return new Promise((resolve) => {
    let settled = false

    const finish = (worker: ServiceWorker | undefined) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      registration.removeEventListener('updatefound', onUpdateFound)
      resolve(worker)
    }

    const watchInstalling = (worker: ServiceWorker | null) => {
      if (!worker) return
      if (worker.state === 'installed') {
        finish(registration.waiting ?? worker)
        return
      }
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') {
          finish(registration.waiting ?? worker)
        }
      })
    }

    const onUpdateFound = () => {
      watchInstalling(registration.installing)
    }

    const timer = window.setTimeout(() => {
      finish(registration.waiting ?? undefined)
    }, timeoutMs)

    registration.addEventListener('updatefound', onUpdateFound)
    watchInstalling(registration.installing)
    registration.update().catch(() => {})
  })
}

function navigateForUpdate() {
  const target = resolveUpdateReloadTarget()
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (target === current) {
    window.location.reload()
    return
  }
  window.location.assign(target)
}

async function reloadForUpdate() {
  const registration =
    swRegistration ??
    (await navigator.serviceWorker?.ready.catch(() => undefined))

  if (registration && !registration.waiting) {
    await waitForWaitingWorker(registration, WAITING_WORKER_TIMEOUT_MS)
  }

  const waiting = registration?.waiting

  // Attach AFTER we know whether a waiting worker exists, and BEFORE SKIP_WAITING,
  // so a fast controllerchange is not missed and the timeout does not start too early.
  const controllerChanged = waiting
    ? waitForControllerChange(CONTROLLER_CHANGE_TIMEOUT_MS)
    : Promise.resolve()

  waiting?.postMessage({ type: 'SKIP_WAITING' })

  if (updateSW) {
    try {
      // Pass false so vite-plugin-pwa activates the waiting SW without its own
      // reload; we reload once below after controllerchange.
      await Promise.race([
        updateSW(false),
        new Promise<void>((resolve) => window.setTimeout(resolve, 1_500)),
      ])
    } catch {
      // vite-plugin-pwa may fail; we force reload below
    }
  }

  await controllerChanged
  navigateForUpdate()
}

export async function applyAppUpdate() {
  if (isApplying) return
  isApplying = true
  sessionStorage.removeItem(DISMISS_KEY)
  sessionStorage.setItem(UPDATE_APPLIED_KEY, String(Date.now()))
  // Hide immediately so a slow SW activate doesn't leave a stale banner up.
  clearUpdateAvailable()

  try {
    await reloadForUpdate()
  } catch {
    navigateForUpdate()
  } finally {
    window.setTimeout(() => {
      isApplying = false
    }, 5_000)
  }
}

function isSensitivePage(): boolean {
  const path = window.location.pathname
  return (
    path.startsWith('/online-booking/') ||
    path.startsWith('/onboarding') ||
    path.startsWith('/login') ||
    path.startsWith('/forgot-password') ||
    path.startsWith('/reset-password') ||
    path.startsWith('/email-preferences') ||
    path.startsWith('/notifications/optout')
  )
}

function hasBlockingOverlay(): boolean {
  return !!document.querySelector(
    '.ReactModal__Overlay--after-open, [role="dialog"][aria-modal="true"]'
  )
}

function isUserIdle(minIdleMs = 3 * 60 * 1000): boolean {
  return Date.now() - lastActivity >= minIdleMs
}

function shouldDeferUpdate(): boolean {
  if (!isUpdateBannerAllowed()) return true
  if (Date.now() < dismissUntil) return true
  if (isSensitivePage()) return true
  if (hasBlockingOverlay()) return true
  return false
}

async function syncVersionState(source = 'sync') {
  const remoteBuildId = await fetchRemoteBuildId()
  if (isLocalBuildCurrent(remoteBuildId)) {
    acknowledgeCurrentBuild()
    return true
  }

  if (import.meta.env.DEV) {
    console.debug('[app-update] version mismatch:', source, remoteBuildId)
  }

  return false
}

function markUpdateAvailable(source = 'unknown') {
  // Right after Update → reload, version/SW checks can briefly still look stale.
  // Don't flash the banner again until the grace window ends.
  if (isWithinPostUpdateGrace()) {
    void syncVersionState(`post-update:${source}`).then((isCurrent) => {
      if (isCurrent) {
        clearUpdateAppliedMarker()
      }
    })
    return
  }

  if (readUpdateAppliedAt()) {
    clearUpdateAppliedMarker()
  }

  const wasNeeded = state.needRefresh
  pendingRefresh = true
  state = { ...state, needRefresh: true }

  if (import.meta.env.DEV) {
    console.debug('[app-update] update available:', source)
  }

  if (!wasNeeded) {
    updateChannel?.postMessage({ type: 'update-available' })
  }

  emit()
}

function schedulePostUpdateRecheck() {
  const appliedAt = readUpdateAppliedAt()
  if (!appliedAt) return

  const remaining = Math.max(0, POST_UPDATE_GRACE_MS - (Date.now() - appliedAt))
  window.setTimeout(() => {
    if (!readUpdateAppliedAt()) return
    void syncVersionState('post-update-grace-end').then((isCurrent) => {
      if (isCurrent) {
        clearUpdateAppliedMarker()
        return
      }
      clearUpdateAppliedMarker()
      markUpdateAvailable('post-update-grace-end')
    })
  }, remaining)
}

function setupUpdateBroadcast() {
  if (typeof BroadcastChannel === 'undefined') return

  updateChannel = new BroadcastChannel(UPDATE_CHANNEL)
  updateChannel.onmessage = (event) => {
    if (event.data?.type !== 'update-available') return
    void syncVersionState('broadcast').then((isCurrent) => {
      if (!isCurrent) {
        markUpdateAvailable('broadcast')
      }
    })
  }
}

function tryAutoApply() {
  if (!pendingRefresh && !state.needRefresh) return
  if (shouldDeferUpdate()) return
  if (!isUserIdle()) return
  void applyAppUpdate()
}

function watchRegistration(registration: ServiceWorkerRegistration) {
  const maybeMarkFromSw = (source: string) => {
    if (!registration.waiting && source === 'sw-waiting') return
    void syncVersionState(source).then((isCurrent) => {
      if (!isCurrent) {
        markUpdateAvailable(source)
      }
    })
  }

  if (registration.waiting && navigator.serviceWorker.controller) {
    maybeMarkFromSw('sw-waiting')
  }

  registration.addEventListener('updatefound', () => {
    const newWorker = registration.installing
    if (!newWorker) return

    newWorker.addEventListener('statechange', () => {
      if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
        maybeMarkFromSw('sw-installed')
      }
    })
  })
}

async function pollVersion(source: string) {
  if (document.visibilityState !== 'visible') return

  const remoteBuildId = await fetchRemoteBuildId()
  if (!remoteBuildId) return

  if (isLocalBuildCurrent(remoteBuildId)) {
    acknowledgeCurrentBuild()
    return
  }

  markUpdateAvailable(source)
  swRegistration?.update().catch(() => {})
}

function scheduleUpdateChecks(registration: ServiceWorkerRegistration) {
  watchRegistration(registration)

  const check = (source: string) => {
    if (document.visibilityState !== 'visible') return
    registration.update().catch(() => {})
    if (registration.waiting && navigator.serviceWorker.controller) {
      void syncVersionState(`${source}-sw-waiting`).then((isCurrent) => {
        if (!isCurrent) markUpdateAvailable(`${source}-sw-waiting`)
      })
    }
    void pollVersion(`sw-check:${source}`)
  }

  check('init')

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      check('visibility')
    }
  })
  window.addEventListener('focus', () => check('focus'))
  window.setInterval(() => check('interval'), SW_CHECK_INTERVAL_MS)
}

function scheduleVersionPolling() {
  if (versionPollStarted) return
  versionPollStarted = true

  void pollVersion('version.json:init')
  window.setInterval(() => void pollVersion('version.json:interval'), VERSION_POLL_INTERVAL_MS)
}

function trackUserActivity() {
  const bump = () => {
    lastActivity = Date.now()
  }
  ;['mousedown', 'keydown', 'touchstart', 'scroll'].forEach((event) => {
    document.addEventListener(event, bump, { passive: true })
  })
}

function trackVisibilityAutoApply() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now()
      return
    }

    if (document.visibilityState !== 'visible') return

    const awayMs = hiddenAt ? Date.now() - hiddenAt : 0
    if (awayMs < 60_000) return
    if (!pendingRefresh && !state.needRefresh) return
    if (shouldDeferUpdate()) return

    void applyAppUpdate()
  })
}

function isStaleChunkError(message: string): boolean {
  return (
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Loading chunk') ||
    message.includes('Importing a module script failed') ||
    message.includes('error loading dynamically imported module')
  )
}

function handleStaleAssets() {
  const version = import.meta.env.VITE_APP_VERSION ?? 'unknown'
  const reloadKey = `${CHUNK_RELOAD_KEY}:${version}`

  const reloadOnce = () => {
    if (sessionStorage.getItem(reloadKey)) return
    sessionStorage.setItem(reloadKey, '1')
    window.location.reload()
  }

  window.addEventListener('error', (event: ErrorEvent) => {
    const message = event.message ?? ''
    if (isStaleChunkError(message)) reloadOnce()
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : ''
    if (isStaleChunkError(message)) {
      event.preventDefault()
      reloadOnce()
    }
  })
}

function trackServiceWorkerActivation() {
  if (!('serviceWorker' in navigator)) return

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    void syncVersionState('controllerchange')
  })
}

export function initAppUpdate() {
  dismissUntil = readDismissUntil()
  setupUpdateBroadcast()
  trackUserActivity()
  trackVisibilityAutoApply()
  trackServiceWorkerActivation()
  handleStaleAssets()
  window.setInterval(tryAutoApply, 30_000)
  scheduleVersionPolling()
  schedulePostUpdateRecheck()
  void syncVersionState('init')

  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      markUpdateAvailable('sw-need-refresh')
    },
    onOfflineReady() {
      state = { ...state, offlineReady: true }
      emit()
    },
    onRegisteredSW(_swUrl, registration) {
      swRegistration = registration
      scheduleUpdateChecks(registration)
    },
    onRegisterError(error) {
      console.warn('Service worker registration failed:', error)
    },
  })
}
