 const slug = (value = '') =>
  value.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const normalizeIndustryKey = (value = '') => {
  const lower = value.toLowerCase()
  if (lower.includes('semi')) return 'semiconductors'
  if (lower.includes('pharma')) return 'pharmaceuticals'
  if (lower.includes('food')) return 'food'
  if (lower.includes('agri')) return 'food'
  if (lower.includes('energy')) return 'energy'
  if (lower.includes('auto')) return 'automotive'
  return slug(value)
}

export const getScopedIndustryKeys = (suppliers = []) =>
  [...new Set(suppliers.map((s) => normalizeIndustryKey(s.industry)))]

export const getScopedAlerts = (alerts = [], scopedSuppliers = []) => {
  const supplierIds = new Set(scopedSuppliers.map((s) => s.id))
  const industries = new Set(getScopedIndustryKeys(scopedSuppliers))

  return alerts.filter((alert) => {
    if (alert.supplierId && supplierIds.has(alert.supplierId)) return true
    return industries.has(normalizeIndustryKey(alert.industry || ''))
  })
}

export const getScopedPredictions = (predictions = [], scopedSuppliers = []) => {
  const activeIndustries = getScopedIndustryKeys(scopedSuppliers)
  if (activeIndustries.length === 0) return []

  return predictions.map((row) => {
    const scoped = { week: row.week }
    activeIndustries.forEach((key) => {
      if (row[key] != null) scoped[key] = row[key]
    })
    return scoped
  })
}

export const buildScopedIndustries = (scopedSuppliers = [], dummyIndustries = []) => {
  const groups = new Map()

  scopedSuppliers.forEach((supplier) => {
    const key = normalizeIndustryKey(supplier.industry)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(supplier)
  })

  return [...groups.entries()].map(([key, items]) => {
    const avgRisk = Math.round(items.reduce((sum, s) => sum + s.riskScore, 0) / items.length)
    const criticalNodes = items.filter((s) => s.riskScore >= 70 || s.concentration === 'Critical').length
    const meta = dummyIndustries.find((item) => item.id === key) || {}

    return {
      id: key,
      name: meta.name || items[0]?.industry || key,
      icon: meta.icon || '🏭',
      riskLevel: avgRisk >= 70 ? 'HIGH' : avgRisk >= 40 ? 'MEDIUM' : 'LOW',
      riskScore: avgRisk,
      keyRisks: meta.keyRisks || [],
      trend: meta.trend || 'stable',
      supplierCount: items.length,
      criticalNodes,
      gdpImpact: meta.gdpImpact || 'N/A',
    }
  })
}

export const getScopedSPOF = (spof = [], scopedSuppliers = []) => {
  const supplierIds = new Set(scopedSuppliers.map((s) => s.id))
  const industries = new Set(getScopedIndustryKeys(scopedSuppliers))

  return spof.filter((item) => {
    if (item.supplierId && supplierIds.has(item.supplierId)) return true
    return industries.has(normalizeIndustryKey(item.industry || ''))
  })
}

export const getScopedAlternatives = (alternatives = [], scopedSuppliers = []) => {
  const supplierIds = new Set(scopedSuppliers.map((s) => s.id))
  return alternatives.filter((item) => supplierIds.has(item.targetSupplierId))
}

const countryToRegions = {
  taiwan: ['east asia'],
  china: ['east asia', 'se asia'],
  'south korea': ['east asia'],
  japan: ['east asia'],
  india: ['south asia'],
  germany: ['western europe'],
  netherlands: ['western europe'],
  denmark: ['western europe'],
  russia: ['eastern europe', 'siberia'],
  ukraine: ['eastern europe'],
  argentina: ['andes region'],
  'dr congo': ['dr congo', 'west africa'],
  'saudi arabia': ['middle east'],
  usa: ['north america'],
  'new zealand': ['australia'],
}

export const getScopedHeatmapRegions = (regions = [], scopedSuppliers = []) => {
  const regionTerms = new Set()
  const industries = getScopedIndustryKeys(scopedSuppliers)

  scopedSuppliers.forEach((supplier) => {
    const mapped = countryToRegions[(supplier.country || '').toLowerCase()] || []
    mapped.forEach((item) => regionTerms.add(item))
  })

  return regions.filter((region) => {
    const haystack = `${region.name} ${region.reason}`.toLowerCase()
    if ([...regionTerms].some((term) => haystack.includes(term))) return true
    if (industries.some((key) => haystack.includes(key.replace(/-/g, ' ')))) return true
    return false
  })
}

export const getScopedSimulationScenarios = (scenarios = [], scopedSuppliers = []) => {
  const supplierIds = new Set(scopedSuppliers.map((s) => s.id))
  const industries = new Set(getScopedIndustryKeys(scopedSuppliers))

  return scenarios.filter((scenario) => {
    if (scenario.supplierId && supplierIds.has(scenario.supplierId)) return true
    if ((scenario.affectedSuppliers || []).some((id) => supplierIds.has(id))) return true
    return industries.has(normalizeIndustryKey(scenario.name || '')) || industries.has(normalizeIndustryKey(scenario.description || ''))
  })
}

export const getScopedPorts = (ports = [], scopedSuppliers = []) => {
  const countries = new Set(scopedSuppliers.map((s) => (s.country || '').toLowerCase()))
  return ports.filter((port) => {
    const portCountry = (port.country || '').toLowerCase()
    if (countries.has(portCountry)) return true
    if (countries.has('china') && portCountry === 'singapore') return true
    if (countries.has('taiwan') && (portCountry === 'china' || portCountry === 'south korea')) return true
    if (countries.has('germany') && portCountry === 'netherlands') return true
    return false
  })
}

export const getScopedRoutes = (routes = [], scopedPorts = []) => {
  const portIds = new Set(scopedPorts.map((p) => p.id))
  return routes.filter((route) => portIds.has(route.from) || portIds.has(route.to))
}

export const getScopedRiskTrend = (trend = [], scopedSuppliers = []) => {
  if (!scopedSuppliers.length) return []
  const avg = Math.round(scopedSuppliers.reduce((sum, s) => sum + s.riskScore, 0) / scopedSuppliers.length)
  const modifier = avg / 70

  return trend.map((item) => ({
    ...item,
    global: Math.max(0, Math.min(100, Math.round(item.global * modifier))),
    geopolitical: Math.max(0, Math.min(100, Math.round(item.geopolitical * modifier))),
    climate: Math.max(0, Math.min(100, Math.round(item.climate * modifier))),
    financial: Math.max(0, Math.min(100, Math.round(item.financial * modifier))),
  }))
}
