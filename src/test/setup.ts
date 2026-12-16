import '@testing-library/jest-dom/vitest'

// jsdom has no layout, so offsetParent is always null. GSAP reads that as « not rendered » and
// briefly re-attaches the element to measure it, which silently drops focus (jsdom's removing
// steps). Rendered elements in a browser have an offsetParent: mirror that here.
if (typeof HTMLElement !== 'undefined') {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get(this: HTMLElement) {
      return this.isConnected ? this.parentElement : null
    },
  })
}
