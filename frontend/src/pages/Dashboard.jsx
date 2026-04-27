import { useNavigate } from 'react-router-dom'
import Sk from '../components/Skeleton'
import { useEffect, useState } from 'react'
import { Network, Plus } from 'lucide-react'
import { motion } from 'framer-motion'
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell
} from 'recharts'
import {
  getRiskColor, getRiskLevel,
} from '../lib/riskUtils'
import useApi from '../hooks/useApi'
import useRealtime from '../hooks/useRealtime'
import { getAlerts, getRiskTrend, getRiskPrediction, getRiskIndustries, getMyChain, getPredictiveOverview } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import useCompanyScope from '../hooks/useCompanyScope'
import { buildScopedIndustries, getScopedAlerts, getScopedPredictions, getScopedRiskTrend } from '../lib/companyScope'
import PredictiveRiskMap from '../components/PredictiveRiskMap'

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload?.length) {
    return (
      <div className="glass-card p-2.5 text-xs shadow-xl">
        <p className="font-semibold text-slate-300 mb-1">{label}</p>
        {payload.map((p, i) => (
          <p key={i} style={{ color: p.color }}>{p.name}: {p.value}</p>
        ))}
      </div>
    )
  }
  return null
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { suppliers } = useCompanyScope()
  const [predictiveRefreshKey, setPredictiveRefreshKey] = useState(0)

  // Check if user has any suppliers in their personal chain
  const [chainLoaded, setChainLoaded] = useState(false)
  const [hasChain, setHasChain] = useState(true)

  // PS6: Real-time Command Center WebSocket state
  const [liveWsData, setLiveWsData] = useState(null)
  const [anomalies, setAnomalies] = useState([])

  useEffect(() => {
    // Only connect if user is loaded to avoid unnecessary connects on login screen
    if (!user?.email) return
    const wsUrl = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' 
      ? 'ws://localhost:8000/api/realtime/ws' 
      : `wss://${window.location.host}/api/realtime/ws`;
      
    const ws = new WebSocket(wsUrl)
    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data)
        setLiveWsData(payload)
        setAnomalies(prev => {
          if (!prev.includes(payload.recent_anomaly)) {
              return [payload.recent_anomaly, ...prev].slice(0, 5)
          }
          return prev
        })
      } catch (e) { console.error(e) }
    }
    return () => ws.close()
  }, [user?.email])

  useEffect(() => {
    if (!user?.email) { setChainLoaded(true); return }
    getMyChain(user.email, { name: user.name, company: user.company })
      .then(data => {
        setHasChain((data?.suppliers?.length ?? 0) > 0)
        setChainLoaded(true)
      })
      .catch(() => { setHasChain(true); setChainLoaded(true) })
  }, [user?.email, user?.name, user?.company])

  const { data: alertsData }    = useApi(getAlerts,    [])
  const { data: trendData }     = useApi(getRiskTrend, [])
  const { data: predData }      = useApi(getRiskPrediction, [])
  const { data: industriesData } = useApi(getRiskIndustries, [])
  const supplierScopeKey = suppliers.map((supplier) => supplier.id).join('|')
  const { data: predictiveData } = useApi(() => getPredictiveOverview(suppliers.map((supplier) => supplier.id)), [supplierScopeKey, predictiveRefreshKey])
  const { data: live, lastUpdated } = useRealtime(60_000)

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setPredictiveRefreshKey((current) => current + 1)
    }, 60_000)
    return () => window.clearInterval(intervalId)
  }, [])

  const alerts             = getScopedAlerts(alertsData?.alerts ?? [], suppliers)
  const riskTrend          = getScopedRiskTrend(trendData?.trend ?? [], suppliers)
  const disruptionPredictions = predData?.predictions ?? []
  const scopedIndustries = buildScopedIndustries(suppliers, industriesData?.industries ?? [])

  const highRisk      = suppliers.filter(s => s.riskScore >= 70).length
  const mediumRisk    = suppliers.filter(s => s.riskScore >= 40 && s.riskScore < 70).length
  const lowRisk       = suppliers.filter(s => s.riskScore < 40).length
  const criticalAlerts = alerts.filter(a => (a.type === 'CRITICAL' || a.type === 'critical') && a.status === 'active').length
  const avgRisk       = suppliers.length ? Math.round(suppliers.reduce((sum, s) => sum + s.riskScore, 0) / suppliers.length) : 0

  const riskDist = [
    { name: 'Low', value: lowRisk, color: '#10b981' },
    { name: 'Medium', value: mediumRisk, color: '#f59e0b' },
    { name: 'High', value: highRisk, color: '#ef4444' },
  ]

  const industryBar = scopedIndustries.map(i => ({
    name: i.name.split(' ')[0],
    risk: i.riskScore,
    fill: i.riskScore >= 70 ? '#ef4444' : i.riskScore >= 40 ? '#f59e0b' : '#10b981',
  }))

  const topRiskSuppliers = [...suppliers].sort((a, b) => b.riskScore - a.riskScore).slice(0, 5)
  const recentAlerts = alerts.slice(0, 4)
  const predictiveSuppliers = predictiveData?.suppliers ?? []
  const predictiveSummary = predictiveData?.summary ?? { high_risk_suppliers: 0, average_probability: 0, active_alerts: 0, external_event_count: 0 }
  const predictiveTrend = predictiveData?.trend ?? []
  const predictiveDistribution = predictiveData?.distribution ?? []
  const predictiveEvents = predictiveData?.external_events?.slice(0, 5) ?? []
  const topPredictedSuppliers = predictiveSuppliers.slice(0, 6).map((supplier) => ({
    name: supplier.supplier_name,
    probability: supplier.disruption_probability_pct,
    fill: supplier.disruption_probability >= 0.65 ? '#ef4444' : supplier.disruption_probability >= 0.4 ? '#f59e0b' : '#10b981',
  }))

  // ── Skeleton while chain data is loading ──────────────────────────────
  if (!chainLoaded) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <Sk.StatCard key={i} />)}
        </div>
        <div className="grid grid-cols-3 gap-4">
          <div className="col-span-2 space-y-4">
            <Sk.Card><Sk.ChartBox h="h-48" /></Sk.Card>
            <Sk.Card><Sk.ChartBox h="h-40" /></Sk.Card>
          </div>
          <div className="space-y-4">
            <Sk.Card className="h-48" />
            <Sk.Card className="h-40" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Sk.Card><Sk.ChartBox h="h-52" /></Sk.Card>
          <Sk.Card>{[1,2,3,4].map(i => <Sk.Row key={i} w={i%2===0?'w-3/4':'w-full'} />)}</Sk.Card>
        </div>
      </div>
    )
  }

  // Show empty-state for users who have not added any suppliers yet
  if (chainLoaded && !hasChain) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col items-center justify-center py-24 text-center gap-6"
      >
        <div className="w-24 h-24 rounded-3xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
          <Network size={40} className="text-blue-400" />
        </div>
        <div>
          <h2 className="text-white text-2xl font-bold mb-2">
            Welcome to Resilio{user?.company ? `, ${user.company}` : ''}!
          </h2>
          <p className="text-slate-400 max-w-lg text-sm leading-relaxed">
            Your transit logistics dashboard is ready. Start by adding your key hubs
            and we'll automatically map their connected routes — giving you full
            multi-tier network visibility.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => navigate('/my-chain')}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl transition-colors shadow-lg shadow-blue-500/25"
          >
            <Plus size={18} /> Add Your First Hub
          </button>
        </div>
      </motion.div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stat-card glow-blue">
          <div className="text-slate-400 text-xs font-medium">Active Shipments</div>
          <div className="text-3xl font-bold text-white">{suppliers.length}</div>
          <div className="text-xs text-slate-500">Across {[...new Set(suppliers.map(s => s.country))].length} countries</div>
        </div>
        <div className="stat-card">
          <div className="text-slate-400 text-xs font-medium">Avg Network Risk</div>
          <div className="text-3xl font-bold" style={{ color: getRiskColor(avgRisk) }}>{avgRisk}</div>
          <div className="text-xs text-amber-400 font-medium">{getRiskLevel(avgRisk)} RISK</div>
        </div>
        <div className="stat-card glow-red">
          <div className="text-slate-400 text-xs font-medium">Critical Alerts</div>
          <div className="text-3xl font-bold text-red-400">{criticalAlerts}</div>
          <div className="text-xs text-red-400/70">Requires immediate action</div>
        </div>
        <div className="stat-card">
          <div className="text-slate-400 text-xs font-medium">Bottlenecked Hubs</div>
          <div className="text-3xl font-bold text-red-400">{highRisk}</div>
          <div className="flex items-center gap-2 mt-1">
            <div className="flex-1 risk-bar">
              <div className="risk-bar-fill bg-red-500" style={{ width: `${(highRisk / suppliers.length) * 100}%` }}></div>
            </div>
            <span className="text-xs text-slate-500">{Math.round((highRisk / suppliers.length) * 100)}%</span>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-12 gap-4">
        {/* Risk Trend Chart */}
        <div className="col-span-8 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Network Risk Trend</h3>
            <span className="text-xs text-slate-500">Last 8 months</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={riskTrend}>
              <defs>
                <linearGradient id="globalGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="geoGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} domain={[0, 100]} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="global" name="Global" stroke="#3b82f6" fill="url(#globalGrad)" strokeWidth={2} dot={false} />
              <Area type="monotone" dataKey="geopolitical" name="Geopolitical" stroke="#ef4444" fill="url(#geoGrad)" strokeWidth={2} dot={false} />
              <Area type="monotone" dataKey="climate" name="Climate" stroke="#10b981" fill="none" strokeWidth={1.5} strokeDasharray="4 2" dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Risk Distribution */}
        <div className="col-span-4 glass-card p-5">
            <h3 className="section-title mb-4">Hub Risk Distribution</h3>
          <ResponsiveContainer width="100%" height={140}>
            <PieChart>
              <Pie data={riskDist} cx="50%" cy="50%" innerRadius={45} outerRadius={65} dataKey="value" paddingAngle={3}>
                {riskDist.map((entry, i) => (
                  <Cell key={i} fill={entry.color} strokeWidth={0} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-2 mt-2">
            {riskDist.map(d => (
              <div key={d.name} className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ backgroundColor: d.color }}></div>
                <span className="text-xs text-slate-400 flex-1">{d.name} Risk</span>
                <span className="text-xs font-semibold text-slate-200">{d.value} suppliers</span>
              </div>
            ))}
          </div>
        </div>

        {/* Industry Risk Bar */}
        <div className="col-span-5 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Trade Lane Risk Levels</h3>
            <button onClick={() => navigate('/risk-scoring')} className="text-xs text-blue-400 hover:text-blue-300">View →</button>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={industryBar} barSize={28}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} domain={[0, 100]} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="risk" name="Risk Score" radius={[4, 4, 0, 0]}>
                {industryBar.map((entry, i) => (
                  <Cell key={i} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Top Risk Suppliers */}
        <div className="col-span-7 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Top Congested Hubs</h3>
            <button onClick={() => navigate('/risk-scoring')} className="text-xs text-blue-400 hover:text-blue-300">View all →</button>
          </div>
          <div className="space-y-2.5">
            {topRiskSuppliers.map((s, i) => (
              <div key={s.id} className="flex items-center gap-3">
                <span className="text-xs text-slate-600 w-4">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-200 truncate">{s.name}</span>
                    <span className="text-xs text-slate-500">{s.country}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 risk-bar">
                      <div
                        className="risk-bar-fill"
                        style={{
                          width: `${s.riskScore}%`,
                          backgroundColor: getRiskColor(s.riskScore)
                        }}
                      ></div>
                    </div>
                    <span className="text-xs font-bold" style={{ color: getRiskColor(s.riskScore) }}>{s.riskScore}</span>
                  </div>
                </div>
                <span className={getRiskLevel(s.riskScore) === 'HIGH' ? 'risk-badge-high' : getRiskLevel(s.riskScore) === 'MEDIUM' ? 'risk-badge-medium' : 'risk-badge-low'}>
                  {getRiskLevel(s.riskScore)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Alerts */}
        <div className="col-span-6 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Recent Alerts</h3>
            <button onClick={() => navigate('/alerts')} className="text-xs text-blue-400 hover:text-blue-300">View all →</button>
          </div>
          <div className="space-y-2">
            {recentAlerts.map(alert => {
              const typeColors = {
                CRITICAL: 'border-red-500/60 bg-red-500/5',
                HIGH: 'border-orange-500/60 bg-orange-500/5',
                MEDIUM: 'border-amber-500/60 bg-amber-500/5',
                LOW: 'border-blue-500/60 bg-blue-500/5',
              }
              const textColors = {
                CRITICAL: 'text-red-400',
                HIGH: 'text-orange-400',
                MEDIUM: 'text-amber-400',
                LOW: 'text-blue-400',
              }
              return (
                <div key={alert.id} className={`flex items-start gap-3 p-3 rounded-lg border-l-2 ${typeColors[alert.type]}`}>
                  <div className={`text-xs font-bold flex-shrink-0 min-w-[52px] ${textColors[alert.type]}`}>{alert.type}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-slate-200">{alert.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{alert.supplier} · {new Date(alert.timestamp).toLocaleTimeString()}</p>
                  </div>
                  <div className="flex-shrink-0 text-xs text-slate-500">{alert.probability}%</div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Disruption Forecast */}
        <div className="col-span-6 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">4-Week Disruption Forecast</h3>
            <button onClick={() => navigate('/prediction')} className="text-xs text-blue-400 hover:text-blue-300">Details →</button>
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={disruptionPredictions} barSize={10}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="week" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} domain={[0, 100]} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="ocean" name="Ocean Freight" fill="#3b82f6" radius={[2, 2, 0, 0]} />
              <Bar dataKey="rail" name="Rail Transit" fill="#ef4444" radius={[2, 2, 0, 0]} />
              <Bar dataKey="road" name="Road/Trucking" fill="#f59e0b" radius={[2, 2, 0, 0]} />
              <Bar dataKey="air" name="Air Cargo" fill="#10b981" radius={[2, 2, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="glass-card p-5 border border-cyan-500/20">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="section-title">Predictive Risk Modeling</h3>
            <p className="text-xs text-slate-500 mt-1">Route congestion, weather, and carrier reliability signals are continuously analyzed for delay probabilities.</p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Selected Model</div>
            <div className="text-sm font-semibold text-cyan-300">{predictiveData?.model?.selected || 'Loading…'}</div>
            <div className="text-xs text-slate-500">Accuracy {predictiveData?.model?.accuracy ?? 0}%</div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="stat-card">
            <div className="text-slate-400 text-xs font-medium">High Risk Predictions</div>
            <div className="text-3xl font-bold text-red-400">{predictiveSummary.high_risk_suppliers}</div>
            <div className="text-xs text-slate-500">Probability greater than 65%</div>
          </div>
          <div className="stat-card">
            <div className="text-slate-400 text-xs font-medium">Average Probability</div>
            <div className="text-3xl font-bold text-amber-400">{predictiveSummary.average_probability}%</div>
            <div className="text-xs text-slate-500">Across monitored suppliers</div>
          </div>
          <div className="stat-card">
            <div className="text-slate-400 text-xs font-medium">Active Early Warnings</div>
            <div className="text-3xl font-bold text-orange-400">{predictiveSummary.active_alerts}</div>
            <div className="text-xs text-slate-500">Rule triggered above 65%</div>
          </div>
          <div className="stat-card">
            <div className="text-slate-400 text-xs font-medium">External Event Indicators</div>
            <div className="text-3xl font-bold text-blue-400">{predictiveSummary.external_event_count}</div>
            <div className="text-xs text-slate-500">News and social signals ingested</div>
          </div>
        </div>
      </div>

      {/* PS6: Real-Time Command Center */}
      <div className="glass-card p-5 border border-purple-500/30 shadow-[0_0_20px_rgba(168,85,247,0.15)] relative overflow-hidden">
        {/* Animated background gradient */}
        <div className="absolute inset-0 bg-gradient-to-tr from-purple-500/5 via-transparent to-transparent opacity-50"></div>
        
        <div className="flex items-center justify-between mb-5 relative z-10">
          <div className="flex items-center gap-3">
             <div className="w-3 h-3 rounded-full bg-emerald-400 animate-ping"></div>
             <div>
                <h3 className="section-title text-purple-100">Command Center (Live)</h3>
                <p className="text-xs text-purple-300mt-0.5">Real-time WebSocket connection active</p>
             </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500">Latency</div>
            <div className="text-sm font-semibold text-emerald-400">{'< 40ms'}</div>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 relative z-10">
          {/* Network Health Gauge */}
          <div className="md:col-span-3 flex flex-col items-center justify-center bg-slate-900/40 rounded-xl p-4 border border-slate-700/50">
            <div className="text-xs font-semibold text-slate-400 mb-3 tracking-wider uppercase">Network Health</div>
            <div className="relative w-32 h-32 rounded-full flex items-center justify-center transition-all duration-500" style={{
              boxShadow: liveWsData?.network_health?.status === 'Green' ? '0 0 30px rgba(16,185,129,0.3)' : 
                         liveWsData?.network_health?.status === 'Yellow' ? '0 0 30px rgba(245,158,11,0.3)' : '0 0 30px rgba(239,68,68,0.4)',
              border: `4px solid ${
                liveWsData?.network_health?.status === 'Green' ? '#10b981' : 
                liveWsData?.network_health?.status === 'Yellow' ? '#f59e0b' : '#ef4444'
              }`
            }}>
              <span className="text-4xl font-bold text-white tracking-tighter shadow-sm">{liveWsData?.network_health?.score || 0}<span className="text-xl text-slate-400">%</span></span>
            </div>
            <div className="mt-4 px-3 py-1 bg-slate-800 rounded-full text-xs font-medium border" style={{
              color: liveWsData?.network_health?.status === 'Green' ? '#10b981' : 
                     liveWsData?.network_health?.status === 'Yellow' ? '#f59e0b' : '#ef4444',
              borderColor: liveWsData?.network_health?.status === 'Green' ? 'rgba(16,185,129,0.2)' : 
                           liveWsData?.network_health?.status === 'Yellow' ? 'rgba(245,158,11,0.2)' : 'rgba(239,68,68,0.2)'
            }}>
              {liveWsData?.network_health?.status?.toUpperCase() || 'SCANNING...'}
            </div>
          </div>
          
          {/* Inventory Levels */}
          <div className="md:col-span-4 flex flex-col bg-slate-900/40 rounded-xl p-4 border border-slate-700/50">
            <div className="text-xs font-semibold text-slate-400 mb-4 tracking-wider uppercase">Live Inventory Levels</div>
            <div className="space-y-4 flex-1 justify-center flex flex-col">
              {!liveWsData && <div className="text-slate-500 text-sm italic">Connecting to transit network nodes...</div>}
              {liveWsData?.inventory?.map(inv => {
                const isUnderStock = inv.level < inv.safety_stock;
                return (
                  <div key={inv.item} className="group cursor-pointer">
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-slate-200 font-medium group-hover:text-white transition-colors">{inv.item}</span>
                      <span className={isUnderStock ? "text-red-400 font-bold drop-shadow-[0_0_5px_rgba(239,68,68,0.8)]" : "text-emerald-400 font-medium"}>
                        {inv.level} / 100 <span className="text-slate-500 font-normal">| Min: {inv.safety_stock}</span>
                      </span>
                    </div>
                    <div className="w-full bg-slate-800/80 rounded-full h-2 overflow-hidden border border-slate-700/50">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(inv.level, 100)}%` }}
                        transition={{ duration: 1, type: "spring" }}
                        className={`h-full rounded-full ${isUnderStock ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.6)]' : 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.4)]'}`} 
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Live Anomalies Feed */}
          <div className="md:col-span-5 flex flex-col bg-slate-900/40 rounded-xl p-4 border border-slate-700/50">
             <div className="text-xs font-semibold text-slate-400 mb-4 tracking-wider uppercase">Live Anomaly Feed</div>
             <div className="space-y-2.5 overflow-hidden flex-1">
               {!liveWsData && <div className="text-slate-500 text-sm italic">Listening for anomalies...</div>}
               {anomalies.map((anomaly, i) => (
                 <motion.div 
                   key={`${anomaly}-${i}`}
                   initial={{ opacity: 0, x: -20 }}
                   animate={{ opacity: i === 0 ? [0.5, 1, 0.8] : 1, x: 0, 
                              scale: i === 0 ? [0.98, 1.02, 1] : 1 }}
                   transition={{ duration: i === 0 ? 0.8 : 0.3 }}
                   className={`text-xs p-3 rounded-lg border ${
                     i === 0 
                     ? 'bg-red-500/10 border-red-500/40 text-red-200 shadow-[0_0_15px_rgba(239,68,68,0.15)] glow-red' 
                     : 'bg-slate-800/40 border-slate-700/50 text-slate-300'
                   }`}
                 >
                   <div className="flex items-start gap-2">
                     <span className={`mt-0.5 flex-shrink-0 ${i === 0 ? 'text-red-400 animate-pulse' : 'text-slate-500'}`}>
                         {i === 0 ? '🔴' : '⚫'}
                     </span>
                     <span className="leading-snug">{anomaly}</span>
                   </div>
                 </motion.div>
               ))}
             </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: 'Run Simulation', desc: 'Test hub failure scenarios', path: '/simulation', color: 'blue' },
          { label: 'Transit Network', desc: 'Full network graph view', path: '/graph', color: 'amber' },
          { label: 'Find Alt. Routes', desc: 'Dynamic rerouting engine', path: '/alternatives', color: 'emerald' },
          { label: 'Ask Copilot', desc: 'AI transit logistics insights', path: '/copilot', color: 'purple' },
        ].map(action => (
          <button
            key={action.path}
            onClick={() => navigate(action.path)}
            className="glass-card p-4 text-left hover:bg-slate-700/40 transition-all group"
          >
            <div className="font-semibold text-sm text-slate-200 group-hover:text-white">{action.label}</div>
            <div className="text-xs text-slate-500 mt-0.5">{action.desc}</div>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-12 gap-4">
        <div className="col-span-12 xl:col-span-7 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Disruption Probability by Supplier</h3>
            <span className="text-xs text-slate-500">Predictive model output</span>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={topPredictedSuppliers} barSize={24}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} domain={[0, 100]} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="probability" name="Disruption Probability %" radius={[4, 4, 0, 0]}>
                {topPredictedSuppliers.map((entry, index) => (
                  <Cell key={index} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="col-span-12 xl:col-span-5 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Probability Distribution</h3>
            <span className="text-xs text-slate-500">Current prediction spread</span>
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={predictiveDistribution} barSize={34}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="range" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} allowDecimals={false} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="count" name="Suppliers" fill="#06b6d4" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="col-span-12 xl:col-span-6 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Disruption Probability Trend</h3>
            <span className="text-xs text-slate-500">Near real-time predictive updates</span>
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={predictiveTrend}>
              <defs>
                <linearGradient id="predictiveGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="timestamp" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} domain={[0, 100]} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="average_probability" name="Average Probability %" stroke="#06b6d4" fill="url(#predictiveGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="col-span-12 xl:col-span-6 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">Predictive Risk Map</h3>
            <span className="text-xs text-slate-500">Green low, yellow medium, red high</span>
          </div>
          <PredictiveRiskMap suppliers={predictiveSuppliers} />
        </div>

        <div className="col-span-12 glass-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">External Event Indicators</h3>
            <span className="text-xs text-slate-500">Weather, geopolitical, economic, and social monitoring signals</span>
          </div>
          {predictiveEvents.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
              {predictiveEvents.map((event, index) => (
                <div key={`${event.source}-${index}`} className="bg-slate-900/60 border border-slate-700/50 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`text-[10px] uppercase tracking-wider font-semibold ${event.source === 'news' ? 'text-blue-300' : 'text-pink-300'}`}>
                      {event.source}
                    </span>
                    <span className="text-[10px] text-slate-500">{event.country || event.industry}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-200 leading-snug">{event.title}</div>
                  <div className="text-xs text-slate-500">{event.supplier_name}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500">No external event indicators available yet.</p>
          )}
        </div>
      </div>

      {/* Live Signals */}
      {live && (
        <div className="glass-card p-5 border border-blue-500/20">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></div>
              <h3 className="section-title">Live Signals</h3>
            </div>
            <span className="text-xs text-slate-500">
              {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Updating…'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-4">
            {/* Weather */}
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">⛈ Weather Alerts</div>
              {(live.weather_alerts?.length === 0 && live.weather_conditions?.length === 0) && (
                <p className="text-xs text-slate-500">No data available</p>
              )}
              {/* Show alerts first, fallback to top 3 current conditions */}
              {(live.weather_alerts?.length > 0 ? live.weather_alerts : live.weather_conditions?.slice(0, 3) ?? []).map(w => (
                <div key={w.supplier_id} className="flex items-start gap-2 mb-2">
                  <span className={`text-xs font-bold mt-0.5 flex-shrink-0 ${w.risk_contribution >= 15 ? 'text-red-400' : w.risk_contribution >= 5 ? 'text-amber-400' : 'text-slate-400'}`}>
                    {w.risk_contribution > 0 ? `+${w.risk_contribution}` : '\u2014'}
                  </span>
                  <div>
                    <div className="text-xs font-medium text-slate-200">{w.name}</div>
                    <div className="text-xs text-slate-500">{w.description || w.condition}{w.temp_c != null ? ` · ${Math.round(w.temp_c)}°C` : ''} · {w.country}</div>
                  </div>
                </div>
              ))}
            </div>
            {/* Stock movers */}
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">📈 Stock Movers</div>
              {live.stocks_rate_limited && live.stock_movers?.length === 0 && (
                <div>
                  <p className="text-xs text-amber-400/80">Alpha Vantage daily limit reached</p>
                  <p className="text-xs text-slate-600 mt-0.5">Resets at midnight UTC</p>
                </div>
              )}
              {!live.stocks_rate_limited && live.stock_movers?.length === 0 && (
                <p className="text-xs text-slate-500">No significant moves (≥2%)</p>
              )}
              {live.stock_movers?.slice(0, 3).map(s => (
                <div key={s.supplier_id} className="flex items-center justify-between mb-2">
                  <div>
                    <div className="text-xs font-medium text-slate-200">{s.symbol}</div>
                    <div className="text-xs text-slate-500">{s.supplier_name}</div>
                  </div>
                  <span className={`text-xs font-bold ${s.direction === 'up' ? 'text-emerald-400' : 'text-red-400'}`}>
                    {s.direction === 'up' ? '▲' : '▼'} {Math.abs(s.change_pct).toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
            {/* FX rates */}
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">💱 Key FX Rates (USD)</div>
              {live.exchange_rates?.available === false && (
                <p className="text-xs text-slate-500">Rates unavailable</p>
              )}
              {live.exchange_rates?.rates && (
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {Object.entries(live.exchange_rates.rates).slice(0, 8).map(([cur, rate]) => (
                    <div key={cur} className="flex justify-between text-xs">
                      <span className="text-slate-400">{cur}</span>
                      <span className="text-slate-200 font-medium">{Number(rate).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
