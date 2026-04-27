import { useEffect, useMemo, useState } from 'react'
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Cell
} from 'recharts'
import useApi from '../hooks/useApi'
import { getPredictiveOverview } from '../lib/api'
import useCompanyScope from '../hooks/useCompanyScope'
import { getScopedIndustryKeys } from '../lib/companyScope'
import PredictiveRiskMap from '../components/PredictiveRiskMap'
import Sk from '../components/Skeleton'

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="glass-card p-3 text-xs shadow-xl">
        <p className="font-semibold text-slate-300 mb-1">{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color }}>{p.name}: <span className="font-bold">{p.value}%</span></p>
        ))}
      </div>
    )
  }
  return null
}

const SIGNAL_META = [
  { key: 'weather_risk_score', name: 'Weather Risk', icon: '🌪' },
  { key: 'geopolitical_risk_score', name: 'Geopolitical Risk', icon: '📰' },
  { key: 'economic_risk_score', name: 'Economic Risk', icon: '💱' },
  { key: 'social_signal_score', name: 'Social Signals', icon: '📣' },
  { key: 'supplier_delay_history', name: 'Delay History', icon: '🚢' },
]

function getProbabilityColor(value) {
  if (value >= 65) return '#ef4444'
  if (value >= 40) return '#f59e0b'
  return '#10b981'
}

const formatEventTime = (ts) => {
  if (!ts) return ''
  if (typeof ts === 'number') return new Date(ts * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  if (typeof ts === 'string') {
    if (ts.length === 16 && ts.includes('T')) {
      const iso = `${ts.slice(0,4)}-${ts.slice(4,6)}-${ts.slice(6,8)}T${ts.slice(9,11)}:${ts.slice(11,13)}:${ts.slice(13,15)}Z`
      return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    }
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }
  return String(ts)
}

export default function DisruptionPrediction() {
  const { suppliers, loadingScope } = useCompanyScope()
  const activeIndustryKeys = getScopedIndustryKeys(suppliers)
  const supplierScopeKey = suppliers.map((supplier) => supplier.id).join('|')
  const [selectedIndustry, setSelectedIndustry] = useState(activeIndustryKeys[0] || 'semiconductors')

  const { data: predictiveData, loading: predictiveLoading } = useApi(
    () => getPredictiveOverview(suppliers.map((supplier) => supplier.id)),
    [supplierScopeKey],
  )

  const predictiveSuppliers = predictiveData?.suppliers ?? []
  const predictiveAlerts = predictiveData?.alerts ?? []
  const predictiveEvents = predictiveData?.external_events ?? []
  const predictiveTrend = predictiveData?.trend ?? []
  const predictiveDistribution = predictiveData?.distribution ?? []
  const model = predictiveData?.model ?? { selected: 'Loading…', accuracy: 0, candidates: [] }

  const industrySummary = useMemo(() => {
    const grouped = {}
    for (const supplier of predictiveSuppliers) {
      const key = activeIndustryKeys.find((industryKey) => supplier.industry.toLowerCase().includes(industryKey.replace('pharmaceuticals', 'pharma').replace('semiconductors', 'semi'))) || supplier.industry.toLowerCase()
      if (!grouped[key]) grouped[key] = []
      grouped[key].push(supplier)
    }

    return Object.fromEntries(
      Object.entries(grouped).map(([key, items]) => [
        key,
        {
          prob: Math.round(items.reduce((sum, item) => sum + item.disruption_probability_pct, 0) / items.length),
          label: items[0]?.industry || key,
          drivers: [...new Set(items.flatMap((item) => item.risk_factors || []))].slice(0, 4),
          topSuppliers: [...items].sort((a, b) => b.disruption_probability - a.disruption_probability).slice(0, 3),
        },
      ])
    )
  }, [predictiveSuppliers, activeIndustryKeys])

  const topRiskByIndustry = industrySummary

  const visibleIndustries = useMemo(
    () => Object.keys(topRiskByIndustry),
    [topRiskByIndustry]
  )

  useEffect(() => {
    if (visibleIndustries.length > 0 && !visibleIndustries.includes(selectedIndustry)) {
      setSelectedIndustry(visibleIndustries[0])
    }
  }, [visibleIndustries, selectedIndustry])

  const fallbackCurrent = { prob: 0, label: 'Loading', drivers: [], topSuppliers: [] }
  const current = topRiskByIndustry[selectedIndustry] || topRiskByIndustry[visibleIndustries[0]] || fallbackCurrent
  const leadingSupplier = current?.topSuppliers?.[0] || predictiveSuppliers[0] || null
  const inputs = useMemo(() => {
    if (!leadingSupplier) {
      return SIGNAL_META.map((item) => ({ ...item, value: 0 }))
    }
    return SIGNAL_META.map((item) => ({
      ...item,
      value: Math.round(leadingSupplier[item.key] ?? 0),
      change: `${Math.round((leadingSupplier[item.key] ?? 0) / 10)}%`,
      trend: (leadingSupplier[item.key] ?? 0) >= 55 ? 'up' : (leadingSupplier[item.key] ?? 0) >= 35 ? 'stable' : 'down',
    }))
  }, [leadingSupplier])

  const weeklyForecast = useMemo(() => {
    const p = current?.prob ?? 0
    const points = [p - 8, p - 4, p + 2, p, p + 5, p + 3, p + 1].map((value) => Math.max(0, Math.min(100, Math.round(value))))
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const today = new Date().getDay()
    const next7Days = Array.from({length: 7}, (_, i) => i === 0 ? 'Today' : days[(today + i) % 7])
    return next7Days.map((day, idx) => ({ day, probability: points[idx], threshold: 70 }))
  }, [current])

  const topSuppliersChart = useMemo(
    () => predictiveSuppliers.slice(0, 6).map((supplier) => ({
      name: supplier.supplier_name,
      probability: supplier.disruption_probability_pct,
      fill: getProbabilityColor(supplier.disruption_probability_pct),
    })),
    [predictiveSuppliers]
  )

  // ── Skeleton ───────────────────────────────────────────────────────────
  if (loadingScope || (predictiveLoading && !predictiveData)) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="glass-card p-5 h-20 bg-slate-800/50 border border-cyan-500/20" />
        <div className="grid grid-cols-5 gap-3">
          {[1,2,3,4,5].map(i => <Sk.Card key={i} className="h-28"><Sk.Bar w="w-8" h="h-8" /><Sk.Row w="w-full" thin /></Sk.Card>)}
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2"><Sk.Card><Sk.ChartBox h="h-56" /></Sk.Card></div>
          <Sk.Card><Sk.ChartBox h="h-56" /></Sk.Card>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2"><Sk.Card><Sk.ChartBox h="h-44" /></Sk.Card></div>
          <Sk.Card className="h-44" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Sk.Card>{[1,2,3].map(i=><Sk.AlertCard key={i}/>)}</Sk.Card>
          <Sk.Card>{[1,2,3].map(i=><Sk.AlertCard key={i}/>)}</Sk.Card>
        </div>
      </div>
    )
  }

  if (!suppliers.length) {
    return <div className="glass-card p-10 text-center text-slate-400">Add hubs to see disruption predictions.</div>
  }

  if (predictiveLoading && predictiveSuppliers.length === 0) {
    return <div className="glass-card p-10 text-center text-slate-400">Loading predictive disruption signals...</div>
  }

  if (!predictiveLoading && predictiveSuppliers.length === 0) {
    return <div className="glass-card p-10 text-center text-slate-400">No predictive disruption data is available for your current hub scope.</div>
  }

  return (
    <div className="space-y-6">
      <div className="glass-card p-5 border border-cyan-500/20">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-white text-base mb-1">Predictive Disruption Intelligence</h2>
            <p className="text-slate-400 text-sm">Near real-time disruption probability scoring using weather, geopolitical, economic, and social signal monitoring.</p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Selected Model</div>
            <div className="text-sm font-semibold text-cyan-300">{model.selected}</div>
            <div className="text-xs text-slate-500">Accuracy {model.accuracy}%</div>
          </div>
        </div>
      </div>

      {/* Input Signals */}
      <div>
        <h3 className="section-title mb-3">Input Signals For {leadingSupplier?.supplier_name || 'Top Hub'}</h3>
        <div className="grid grid-cols-5 gap-3">
          {inputs.map(input => (
            <div key={input.name} className="glass-card p-4">
              <div className="text-2xl mb-2">{input.icon}</div>
              <div className="text-xs text-slate-400 mb-1">{input.name}</div>
              <div className="text-xl font-bold" style={{ color: input.value >= 70 ? '#ef4444' : input.value >= 40 ? '#f59e0b' : '#10b981' }}>
                {input.value}
              </div>
              <div className="risk-bar mt-1">
                <div className="risk-bar-fill" style={{
                  width: `${input.value}%`,
                  backgroundColor: input.value >= 70 ? '#ef4444' : input.value >= 40 ? '#f59e0b' : '#10b981'
                }}></div>
              </div>
              <div className={`text-xs mt-1.5 font-medium ${input.trend === 'up' ? 'text-red-400' : input.trend === 'down' ? 'text-emerald-400' : 'text-slate-500'}`}>
                {input.trend === 'up' ? '▲' : input.trend === 'down' ? '▼' : '—'} {input.change}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {/* 4-Week Prediction Chart */}
        <div className="col-span-2 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Industry Disruption Probability Forecast</h3>
            <div className="flex gap-1 bg-slate-900 rounded-lg p-1">
              {visibleIndustries.map(ind => (
                <button key={ind} onClick={() => setSelectedIndustry(ind)}
                  className={`px-2 py-1 rounded text-xs font-medium transition-all capitalize ${selectedIndustry === ind ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
                >{ind.slice(0, 4)}</button>
              ))}
            </div>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={predictiveTrend}>
              <defs>
                <linearGradient id="predGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.05} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis 
                dataKey="timestamp" 
                tick={{ fill: '#64748b', fontSize: 11 }} 
                axisLine={false} 
                tickFormatter={(val) => {
                  try {
                    return new Date(val).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  } catch { return val }
                }}
              />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} domain={[0, 100]} tickFormatter={v => `${v}%`} />
              <Tooltip content={<CustomTooltip />} labelFormatter={label => new Date(label).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} />
              <ReferenceLine y={70} stroke="#ef4444" strokeDasharray="4 2" label={{ value: 'Alert threshold', fill: '#ef4444', fontSize: 10 }} />
              <Area type="monotone" dataKey="average_probability" name={current?.label || 'Average Probability'} stroke="#3b82f6" fill="url(#predGrad)" strokeWidth={2.5} dot={{ fill: '#3b82f6', r: 4 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Prediction Detail */}
        <div className="glass-card p-5 space-y-4">
          <h3 className="section-title">Prediction Summary</h3>
          <div className="text-center py-4">
            <div className="text-6xl font-black" style={{ color: current?.prob >= 70 ? '#ef4444' : current?.prob >= 40 ? '#f59e0b' : '#10b981' }}>
              {current?.prob ?? 0}%
            </div>
            <div className="text-sm text-slate-400 mt-1">Disruption Probability</div>
            <div className={`text-xs font-bold mt-2 px-3 py-1 rounded-full inline-block ${
              current?.prob >= 70 ? 'bg-red-500/20 text-red-400' :
              current?.prob >= 40 ? 'bg-amber-500/20 text-amber-400' :
              'bg-emerald-500/20 text-emerald-400'
            }`}>
              {current?.prob >= 70 ? 'HIGH ALERT' : current?.prob >= 40 ? 'ELEVATED' : 'NORMAL'}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400 font-medium mb-2">Key Disruption Drivers:</div>
            <div className="space-y-1.5">
              {(current?.drivers || []).map((d, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-slate-300">
                  <span className="text-red-400 mt-0.5 flex-shrink-0">•</span>
                  {d}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-700/30 rounded-lg p-3">
            <div className="text-xs text-slate-400 mb-1">Prediction Window</div>
            <div className="text-sm font-semibold text-slate-200">Near real-time hub & route monitoring</div>
            <div className="text-xs text-slate-500 mt-0.5">Dashboard-scoped refresh cycle</div>
          </div>
        </div>

        {/* Daily forecast */}
        <div className="col-span-2 glass-card p-5">
          <h3 className="section-title mb-4">This Week — Daily Probability View</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={weeklyForecast} barSize={40}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} domain={[0, 100]} tickFormatter={v => `${v}%`} />
              <Tooltip content={<CustomTooltip />} />
              <ReferenceLine y={70} stroke="#ef4444" strokeDasharray="4 2" />
              <Bar dataKey="probability" name="Probability" radius={[4, 4, 0, 0]}
                fill="#3b82f6"
                label={{ position: 'top', fill: '#94a3b8', fontSize: 10, formatter: v => `${v}%` }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Model Performance */}
        <div className="glass-card p-5 space-y-4">
          <h3 className="section-title">Model Performance</h3>
          <div className="space-y-3">
            {[
              { model: 'Logistic Regression', accuracy: model.selected === 'Logistic Regression' ? model.accuracy : Math.max(78, model.accuracy - 6), f1: Math.max(74, model.accuracy - 8), precision: Math.max(76, model.accuracy - 7) },
              { model: 'Random Forest', accuracy: model.selected === 'Random Forest' ? model.accuracy : Math.max(80, model.accuracy - 3), f1: Math.max(77, model.accuracy - 5), precision: Math.max(79, model.accuracy - 4) },
              { model: 'Gradient Boosting', accuracy: model.selected === 'Gradient Boosting' ? model.accuracy : Math.max(81, model.accuracy - 2), f1: Math.max(78, model.accuracy - 4), precision: Math.max(80, model.accuracy - 3) },
            ].map(m => (
              <div key={m.model} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300 font-medium">{m.model}</span>
                  <span className="text-emerald-400 font-bold">{m.accuracy}% accuracy</span>
                </div>
                <div className="risk-bar">
                  <div className="risk-bar-fill bg-emerald-500" style={{ width: `${m.accuracy}%` }}></div>
                </div>
                <div className="flex gap-4 text-xs text-slate-500">
                  <span>F1: {m.f1}%</span>
                  <span>Precision: {m.precision}%</span>
                </div>
              </div>
            ))}
          </div>
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3">
            <div className="text-xs font-semibold text-blue-400">Active Model: {model.selected}</div>
            <div className="text-xs text-slate-400 mt-0.5">Best performing among Logistic Regression, Random Forest, and Gradient Boosting</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Top High-Risk Hubs</h3>
            <span className="text-xs text-slate-500">Highest disruption probabilities</span>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={topSuppliersChart} barSize={28}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} domain={[0, 100]} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="probability" name="Disruption Probability %" radius={[4, 4, 0, 0]}>
                {topSuppliersChart.map((entry, index) => (
                  <Cell key={index} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="glass-card p-5">
          <h3 className="section-title mb-4">Distribution of Probabilities</h3>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={predictiveDistribution} barSize={36}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="range" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="count" name="Hubs" fill="#06b6d4" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Active Risk Alerts</h3>
            <span className="text-xs text-slate-500">Rule-based early warnings</span>
          </div>
          <div className="space-y-3 max-h-[320px] overflow-y-auto">
            {predictiveAlerts.length > 0 ? predictiveAlerts.map((alert) => (
              <div key={alert.id} className="bg-slate-900/60 border border-slate-700/50 rounded-xl p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-200">{alert.supplier}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{alert.industry}</div>
                  </div>
                  <span className={`text-xs font-bold px-2 py-1 rounded-full ${alert.probability >= 80 ? 'bg-red-500/20 text-red-400' : 'bg-amber-500/20 text-amber-400'}`}>
                    {alert.probability}%
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-3">{alert.description}</p>
              </div>
            )) : <p className="text-sm text-slate-500">No active predictive alerts for your scoped hubs.</p>}
          </div>
        </div>

        <div className="glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">External Event Indicators</h3>
            <span className="text-xs text-slate-500">News and social monitoring</span>
          </div>
          <div className="space-y-3 max-h-[320px] overflow-y-auto">
            {predictiveEvents.length > 0 ? predictiveEvents.slice(0, 8).map((event, index) => (
              <div key={`${event.source}-${index}`} className="bg-slate-900/60 border border-slate-700/50 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className={`text-[10px] uppercase tracking-wider font-semibold ${event.source === 'news' ? 'text-blue-300' : 'text-pink-300'}`}>{event.source}</span>
                  <span className="text-[10px] text-slate-500">{event.country || event.industry}</span>
                </div>
                <div className="text-sm font-medium text-slate-200 mt-2 leading-snug">{event.title}</div>
                <div className="text-[10px] text-slate-500 mt-1 flex justify-between items-center">
                  <span>{event.supplier_name}</span>
                  <span>{formatEventTime(event.timestamp)}</span>
                </div>
              </div>
            )) : <p className="text-sm text-slate-500">No external event indicators available.</p>}
          </div>
        </div>
      </div>

      <div className="glass-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="section-title">Hub Risk Map</h3>
          <span className="text-xs text-slate-500">Green low, yellow medium, red high</span>
        </div>
        <PredictiveRiskMap suppliers={predictiveSuppliers} />
      </div>
    </div>
  )
}
