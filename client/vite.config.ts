import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { version } from './package.json'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function resolveBuildId(): string {
  if (process.env.BUILD_ID) return process.env.BUILD_ID

  const buildIdPath = path.resolve(__dirname, '.build-id')
  const buildId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  fs.writeFileSync(buildIdPath, buildId, 'utf8')
  return buildId
}

const buildId = resolveBuildId()

const STATIC_PUBLIC_ROUTES = [
  '/home',
  '/terms',
  '/privacy',
  '/refund',
  '/pricing',
  '/instruction',
  '/features',
  '/alternatives',
] as const

function isStaticPublicPath(pathname: string): boolean {
  return STATIC_PUBLIC_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  )
}

const PUBLIC_SPA_PREFIXES = ['/online-booking/', '/booking-widget/', '/qr-login/'] as const

const SPA_SHELL_ROUTES = [
  'login',
  'onboarding',
  'forgot-password',
  'reset-password',
  'email-preferences',
  'schedule',
  'settings',
  'finance',
  'clients',
  'masters',
  'services',
  'locations',
  'reports',
  'discounts',
  'notifications',
  'superadmin',
  'holidays',
  'stripe-settings',
  'export',
  'embed-widget',
  'masters-qr',
  'master',
  'notifications/optout',
] as const

function resolveSpaShellUrl(pathname: string, spaEntry: string): string | null {
  const routeKey = pathname.replace(/^\//, '')
  if (SPA_SHELL_ROUTES.includes(routeKey as typeof SPA_SHELL_ROUTES[number])) {
    return `/${routeKey}/index.html`
  }

  if (PUBLIC_SPA_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return spaEntry
  }

  return null
}

import type { IncomingMessage, ServerResponse } from 'http'

function staticPublicPagesPlugin(): Plugin {
  const createMiddleware = (spaEntry: string) => (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void
  ) => {
    const rawPath = req.url?.split('?')[0] ?? ''
    const pathname = rawPath.replace(/\/$/, '') || '/'

    if (pathname === '/landing') {
      res.statusCode = 301
      res.setHeader('Location', '/')
      res.end()
      return
    }

    if (pathname === '/') {
      req.url = '/home/index.html'
      next()
      return
    }

    const spaShellUrl = resolveSpaShellUrl(pathname, spaEntry)
    if (spaShellUrl) {
      req.url = spaShellUrl
      next()
      return
    }

    if (isStaticPublicPath(pathname)) {
      req.url = `${pathname}/index.html`
    }
    next()
  }

  return {
    name: 'static-public-pages',
    configureServer(server) {
      server.middlewares.use(createMiddleware('/index.html'))
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMiddleware('/app.html'))
    },
  }
}

export default defineConfig({
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(version),
    'import.meta.env.VITE_APP_BUILD_ID': JSON.stringify(buildId)
  },
  build: {
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name].[hash].js',
        chunkFileNames: 'assets/[name].[hash].js',
        assetFileNames: 'assets/[name].[hash].[ext]'
      }
    }
  },
  plugins: [
    staticPublicPagesPlugin(),
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: false,
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'],
        globIgnores: ['**/_assets/**'],
        importScripts: ['/push-handlers.js'],
        // Serve the SPA shell for all CRM/app navigations. Do NOT denylist
        // /schedule, /clients/*, /settings/*, etc. — those only have top-level
        // static shells; nested routes (e.g. /settings/manage-locations) rely on
        // this fallback. Without it, Update → reload hits the static 404 page.
        navigateFallback: '/app.html',
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/ws\//,
          /^\/$/,
          /^\/instruction/,
          /^\/features/,
          /^\/alternatives/,
          /^\/home/,
          /^\/terms/,
          /^\/privacy/,
          /^\/refund/,
          /^\/pricing/,
          /^\/404(?:\.html)?$/,
        ],
        skipWaiting: false,
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cdn\.paddle\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'paddle-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 30
              }
            }
          },
          {
            urlPattern: ({ url }) =>
              url.pathname.includes('/api/master/MasterSchedule'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'master-schedule-api',
              networkTimeoutSeconds: 5,
              expiration: {
                maxEntries: 48,
                maxAgeSeconds: 60 * 60 * 24
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            urlPattern: /\/app\.html$/,
            handler: 'NetworkOnly',
            options: {
              cacheName: 'no-cache'
            }
          }
        ]
      }
    })
  ]
})