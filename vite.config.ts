/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fontPreloadTags } from './src/build/fontPreload'
import { shareTags } from './src/build/siteUrl'

/**
 * Lists the 3D world's code files (the `Game` chunk and the chunks it imports) with their sizes in
 * `assets/world-chunks.json`, for the loading screen to follow the bytes (src/lib/worldLoader.ts).
 */
function worldChunks(): Plugin {
  return {
    name: 'gatta-world-chunks',
    apply: 'build',
    generateBundle(_, bundle) {
      const game = Object.values(bundle).find((c) => c.type === 'chunk' && c.isDynamicEntry && c.name === 'Game')
      if (!game || game.type !== 'chunk') return
      const files: string[] = []
      const add = (file: string) => {
        const c = bundle[file]
        if (files.includes(file) || !c || c.type !== 'chunk' || c.isEntry) return
        files.push(file)
        c.imports.forEach(add)
      }
      add(game.fileName)
      const list = files.map((file) => {
        const c = bundle[file]!
        return { file, bytes: Buffer.byteLength(c.type === 'chunk' ? c.code : '') }
      })
      this.emitFile({ type: 'asset', fileName: 'assets/world-chunks.json', source: JSON.stringify(list) })
    },
  }
}

/** Preloads the fonts of the first paint from index.html (src/build/fontPreload.ts): no reflow when they arrive. */
function preloadFonts(): Plugin {
  let base = '/'
  return {
    name: 'gatta-preload-fonts',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml: {
      order: 'post',
      handler: (_, ctx) => (ctx.bundle ? fontPreloadTags(Object.keys(ctx.bundle), base) : []),
    },
  }
}

/** Absolute share URLs once the domain is known: SITE_URL=https://… npm run build (src/build/siteUrl.ts). */
function siteUrl(): Plugin {
  return {
    name: 'gatta-site-url',
    apply: 'build',
    transformIndexHtml: (html) => shareTags(html, process.env.SITE_URL),
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), worldChunks(), preloadFonts(), siteUrl()],
  build: {
    rolldownOptions: {
      output: {
        // The 3D chunk's libraries as their own files: downloaded in parallel, kept in the browser cache
        // across deploys of the game code, and counted one by one by the loading screen.
        codeSplitting: {
          // a group takes its own modules only, not what they import (React stays in the main chunk)
          includeDependenciesRecursively: false,
          groups: [
            { name: 'vendor-rapier', test: /node_modules[\\/]@dimforge[\\/]/, priority: 3 },
            { name: 'vendor-r3f', test: /node_modules[\\/](@react-three|its-fine|react-use-measure|suspend-react|zustand[\\/]traditional)/, priority: 2 },
            { name: 'vendor-three', test: /node_modules[\\/]three[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
