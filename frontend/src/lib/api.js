const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

async function fetchJSON(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, opts)
  if (!res.ok) throw new Error(`API ${path} → ${res.status}`)
  return res.json()
}

// ── Transit Hubs (legacy alias: suppliers) ────────────────────────────────────
export const getSuppliers = (params = {}) => {
  const q = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null))
  ).toString()
  return fetchJSON(`/api/hubs/${q ? '?' + q : ''}`)
}
export const getHubs = getSuppliers

export const getSupplierAlternatives = (params = {}) => {
  const q = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''))
  ).toString()
  return fetchJSON(`/api/hubs/stats/alternatives${q ? '?' + q : ''}`)
}

export const getRoutes = () => fetchJSON('/api/hubs/routes')
export const getHubStats = () => fetchJSON('/api/hubs/stats/summary')

// ── Shipments ─────────────────────────────────────────────────────────────────
export const getShipments = (params = {}) => {
  const q = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null))
  ).toString()
  return fetchJSON(`/api/shipments/${q ? '?' + q : ''}`)
}
export const getShipmentStats = () => fetchJSON('/api/shipments/stats')
export const getShipment = (id) => fetchJSON(`/api/shipments/${id}`)

// ── Risk ──────────────────────────────────────────────────────────────────────
export const getRiskScores = (industry) =>
  fetchJSON(`/api/risk/scores${industry ? `?industry=${encodeURIComponent(industry)}` : ''}`)

export const getRiskIndustries = () => fetchJSON('/api/risk/industries')
export const getRiskTrend = () => fetchJSON('/api/risk/trend')
export const getRiskPrediction = () => fetchJSON('/api/risk/prediction')
export const getRiskHeatmap = () => fetchJSON('/api/risk/heatmap')

// ── Predictive Risk ───────────────────────────────────────────────────────────
export const getPredictiveOverview = (supplierIds = []) => {
  const q = new URLSearchParams()
  if (supplierIds.length) q.set('supplier_ids', supplierIds.join(','))
  return fetchJSON(`/api/predictive/overview${q.toString() ? `?${q}` : ''}`)
}

// ── Alerts ────────────────────────────────────────────────────────────────────
export const getAlerts = (params = {}) => {
  const q = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v != null))
  ).toString()
  return fetchJSON(`/api/alerts/${q ? '?' + q : ''}`)
}

// ── Simulation ────────────────────────────────────────────────────────────────
export const getSimulationScenarios = () => fetchJSON('/api/simulation/scenarios')
export const getSimulationNetwork = () => fetchJSON('/api/simulation/network')
export const runSimulationAPI = (body) =>
  fetchJSON('/api/simulation/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
export const getSPOF = () => fetchJSON('/api/simulation/spof')

export const findAlternativeRoute = (body) =>
  fetchJSON('/api/simulation/reroute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

// ── Copilot ───────────────────────────────────────────────────────────────────
export const queryCopilot = (query, context) =>
  fetchJSON('/api/copilot/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, context }),
  })

export const queryCopilotStream = async (query, context, handlers = {}) => {
  const { onToken, onDone } = handlers
  const res = await fetch(`${BASE}/api/copilot/query/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, context }),
  })

  if (!res.ok || !res.body) {
    throw new Error(`API /api/copilot/query/stream → ${res.status}`)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8')
  let buffer = ''

  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    const events = buffer.split('\n\n')
    buffer = events.pop() || ''

    for (const event of events) {
      const lines = event.split('\n')
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const payloadText = line.slice(5).trim()
        if (!payloadText) continue

        let payload
        try {
          payload = JSON.parse(payloadText)
        } catch {
          continue
        }

        if (payload.error) {
          throw new Error(payload.error)
        }

        if (payload.token && onToken) {
          onToken(payload.token)
        }

        if (payload.done && onDone) {
          onDone()
        }
      }
    }
  }
}

// ── Realtime ──────────────────────────────────────────────────────────────────
export const getRealtimeDashboard = () => fetchJSON('/api/realtime/dashboard')

// ── My Fleet (formerly My Supply Chain) ──────────────────────────────────────
export const getMyChain = (email, profile = {}) => {
  const params = new URLSearchParams({ email })
  if (profile.name) params.set('name', profile.name)
  if (profile.company) params.set('company', profile.company)
  return fetchJSON(`/api/my/chain?${params}`)
}

export const addToMyChain = (email, supplierId, profile = {}) =>
  fetchJSON('/api/my/chain/suppliers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      name: profile.name || '',
      company: profile.company || '',
      supplier_id: supplierId,
    }),
  })

export const updateChainSupplierStatus = (supplierId, email, status) =>
  fetchJSON(`/api/my/chain/suppliers/${supplierId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, status }),
  })

export const removeFromMyChain = (supplierId, email) =>
  fetchJSON(`/api/my/chain/suppliers/${supplierId}?email=${encodeURIComponent(email)}`, {
    method: 'DELETE',
  })

export const searchCatalog = (email, q = '', industry = '', profile = {}) => {
  const params = new URLSearchParams({ email })
  if (profile.name) params.set('name', profile.name)
  if (profile.company) params.set('company', profile.company)
  if (q) params.set('q', q)
  if (industry) params.set('industry', industry)
  return fetchJSON(`/api/my/catalog?${params}`)
}
