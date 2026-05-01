import axios from 'axios'

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const API = axios.create({
  baseURL: BASE,
})

// Centralized API Routes
export const endpoints = {
  hubs: '/api/hubs',
  hubStats: '/api/hubs/stats/summary',
  hubAlternatives: '/api/hubs/stats/alternatives',
  routes: '/api/hubs/routes',
  shipments: '/api/shipments',
  shipmentStats: '/api/shipments/stats',
  riskScores: '/api/risk/scores',
  riskIndustries: '/api/risk/industries',
  riskTrend: '/api/risk/trend',
  riskPrediction: '/api/risk/prediction',
  riskHeatmap: '/api/risk/heatmap',
  predictiveOverview: '/api/predictive/overview',
  alerts: '/api/alerts',
  simulationScenarios: '/api/simulation/scenarios',
  simulationNetwork: '/api/simulation/network',
  simulationRun: '/api/simulation/run',
  simulationSPOF: '/api/simulation/spof',
  simulationReroute: '/api/simulation/reroute',
  copilotQuery: '/api/copilot/query',
  copilotStream: '/api/copilot/query/stream',
  realtimeDashboard: '/api/realtime/dashboard',
  authLogin: '/api/auth/login',
  myChain: '/api/my/chain',
  myChainSuppliers: '/api/my/chain/suppliers',
  searchCatalog: '/api/my/catalog',
}
// Auth Token Interceptor

API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Render Free Tier Wake-up Logic
API.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.code === 'ECONNABORTED' || !error.response) {
      console.log('Server waking up...')
      // Optional: implement retry logic here if needed
    }
    return Promise.reject(error)
  }
)

async function request(method, path, data = null, params = {}) {
  try {
    const res = await API({
      method,
      url: path,
      data,
      params,
    })
    return res.data
  } catch (err) {
    console.error(`API ${path} error:`, err)
    throw err
  }
}


// ── Transit Hubs (legacy alias: suppliers) ────────────────────────────────────
export const getSuppliers = (params = {}) => {
  const filteredParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v != null)
  )
  return request('GET', endpoints.hubs, null, filteredParams)
}
export const getHubs = getSuppliers

export const getSupplierAlternatives = (params = {}) => {
  const filteredParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v != null && v !== '')
  )
  return request('GET', endpoints.hubAlternatives, null, filteredParams)
}

export const getRoutes = () => request('GET', endpoints.routes)
export const getHubStats = () => request('GET', endpoints.hubStats)

// ── Shipments ─────────────────────────────────────────────────────────────────
export const getShipments = (params = {}) => {
  const filteredParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v != null)
  )
  return request('GET', endpoints.shipments, null, filteredParams)
}
export const getShipmentStats = () => request('GET', endpoints.shipmentStats)
export const getShipment = (id) => request('GET', `${endpoints.shipments}${id}`)

// ── Risk ──────────────────────────────────────────────────────────────────────
export const getRiskScores = (industry) =>
  request('GET', endpoints.riskScores, null, industry ? { industry } : {})

export const getRiskIndustries = () => request('GET', endpoints.riskIndustries)
export const getRiskTrend = () => request('GET', endpoints.riskTrend)
export const getRiskPrediction = () => request('GET', endpoints.riskPrediction)
export const getRiskHeatmap = () => request('GET', endpoints.riskHeatmap)

// ── Predictive Risk ───────────────────────────────────────────────────────────
export const getPredictiveOverview = (supplierIds = []) => {
  const params = {}
  if (supplierIds.length) params.supplier_ids = supplierIds.join(',')
  return request('GET', endpoints.predictiveOverview, null, params)
}

// ── Alerts ────────────────────────────────────────────────────────────────────
export const getAlerts = (params = {}) => {
  const filteredParams = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v != null)
  )
  return request('GET', endpoints.alerts, null, filteredParams)
}

// ── Simulation ────────────────────────────────────────────────────────────────
export const getSimulationScenarios = () => request('GET', endpoints.simulationScenarios)
export const getSimulationNetwork = () => request('GET', endpoints.simulationNetwork)
export const runSimulationAPI = (body) => request('POST', endpoints.simulationRun, body)
export const getSPOF = () => request('GET', endpoints.simulationSPOF)

export const findAlternativeRoute = (body) => request('POST', endpoints.simulationReroute, body)

// ── Copilot ───────────────────────────────────────────────────────────────────
export const queryCopilot = (query, context) =>
  request('POST', endpoints.copilotQuery, { query, context })

export const queryCopilotStream = async (query, context, handlers = {}) => {
  const { onToken, onDone } = handlers
  
  // Use fetch for streaming as axios streaming in browser is complex
  const res = await fetch(`${BASE}${endpoints.copilotStream}`, {
    method: 'POST',
    headers: { 
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${localStorage.getItem('token')}`
    },
    body: JSON.stringify({ query, context }),
  })

  if (!res.ok || !res.body) {
    throw new Error(`API ${endpoints.copilotStream} → ${res.status}`)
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
export const getRealtimeDashboard = () => request('GET', endpoints.realtimeDashboard)

// ── My Fleet (formerly My Supply Chain) ──────────────────────────────────────
export const getMyChain = (email, profile = {}) => {
  const params = { email }
  if (profile.name) params.name = profile.name
  if (profile.company) params.company = profile.company
  return request('GET', endpoints.myChain, null, params)
}

export const addToMyChain = (email, supplierId, profile = {}) =>
  request('POST', endpoints.myChainSuppliers, {
    email,
    name: profile.name || '',
    company: profile.company || '',
    supplier_id: supplierId,
  })

export const updateChainSupplierStatus = (supplierId, email, status) =>
  request('PATCH', `${endpoints.myChainSuppliers}/${supplierId}`, { email, status })

export const removeFromMyChain = (supplierId, email) =>
  request('DELETE', `${endpoints.myChainSuppliers}/${supplierId}`, null, { email })

export const searchCatalog = (email, q = '', industry = '', profile = {}) => {
  const params = { email }
  if (profile.name) params.name = profile.name
  if (profile.company) params.company = profile.company
  if (q) params.q = q
  if (industry) params.industry = industry
  return request('GET', endpoints.searchCatalog, null, params)
}

export default API

