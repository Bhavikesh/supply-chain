import { useState, useEffect, useRef } from 'react'

/**
 * Module-level cache shared across all hook instances.
 * Key = function name + stringified deps. Value = { data, ts }
 * TTL = 60 seconds — after that a background refresh happens
 * but the stale data is returned immediately (stale-while-revalidate).
 */
const CACHE = new Map()
const CACHE_TTL_MS = 60_000 // 60 s

// Helper to generate cache keys safely
function cacheKey(fetchFn, deps) {
  const fnName = fetchFn.name || 'anonymous_fn'
  // Only stringify the fn body if it's an anonymous function, to avoid collisions
  const fnId = fnName === 'anonymous_fn' ? fetchFn.toString() : fnName
  return `${fnId}__${JSON.stringify(deps)}`
}

/**
 * Generic data-fetching hook with stale-while-revalidate caching.
 *
 * @param {() => Promise<any>} fetchFn  - function returning a Promise
 * @param {any[]}              deps     - re-run when these change
 * @param {any}                fallback - value used when the API call fails
 */
export default function useApi(fetchFn, deps = [], fallback = null) {
  const key = cacheKey(fetchFn, deps)
  const cached = CACHE.get(key)

  // If we have a cached value, start in non-loading state so the page
  // renders instantly with stale data. A background refresh will follow.
  const [data, setData] = useState(cached?.data ?? null)
  const [loading, setLoading] = useState(!cached)
  const [error, setError] = useState(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true

    const existing = CACHE.get(key)
    const isFresh = existing && Date.now() - existing.ts < CACHE_TTL_MS

    if (isFresh) {
      // Data is fresh — just use it, no fetch needed
      setData(existing.data)
      setLoading(false)
      setError(null)
      return () => { mounted.current = false }
    }

    // Stale or missing — fetch, but if stale keep showing old data (no spinner)
    if (!existing) setLoading(true)
    setError(null)

    fetchFn()
      .then(d => {
        CACHE.set(key, { data: d, ts: Date.now() })
        if (mounted.current) {
          setData(d)
          setLoading(false)
        }
      })
      .catch(e => {
        if (mounted.current) {
          setError(e.message)
          setData(fallback)
          setLoading(false)
        }
      })

    return () => { mounted.current = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, loading, error }
}

/** Call this to manually bust the cache for a given fetch function + deps. */
export function invalidateCache(fetchFn, deps = []) {
  CACHE.delete(cacheKey(fetchFn, deps))
}
