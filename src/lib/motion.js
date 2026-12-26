import { useEffect } from 'react'

// Reveal-on-scroll without ever hiding content from users without JS or
// when IntersectionObserver is unavailable. Reduced motion gets no transform.
export function useScrollReveal(routeKey) {
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return
    const observer = new IntersectionObserver(entries => {
      for (const {isIntersecting,target} of entries) {
        if (!isIntersecting) continue
        target.classList.add('is-visible')
        observer.unobserve(target)
      }
    }, { rootMargin: '50px 0px', threshold: 0.01 })
    // Sections arrive after the catalog query and lazy routes settle.
    const observe = node => {
      if (node.nodeType !== 1) return
      if (node.matches('[data-reveal]')) observer.observe(node)
      node.querySelectorAll('[data-reveal]').forEach(child => observer.observe(child))
    }
    const root = document.getElementById('root')
    observe(root)
    const additions = new MutationObserver(records => {
      for (const record of records) record.addedNodes.forEach(observe)
    })
    additions.observe(root, { childList: true, subtree: true })
    return () => {
      additions.disconnect()
      observer.disconnect()
    }
  }, [routeKey])
}
