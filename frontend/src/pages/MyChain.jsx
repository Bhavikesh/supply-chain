import { useState, useEffect, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search, Plus, Trash2, PauseCircle, PlayCircle, X,
  ChevronDown, AlertTriangle, ShieldCheck, Globe, Building2,
  Layers, Network, RefreshCw, Info,
} from 'lucide-react'
import toast, { Toaster } from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { invalidateCompanyScope } from '../hooks/useCompanyScope'
import {
  getMyChain, addToMyChain, updateChainSupplierStatus,
  removeFromMyChain, searchCatalog,
} from '../lib/api'
import Sk from '../components/Skeleton'

const RISK_COLOR = (score) =>
  score >= 70 ? '#ef4444' : score >= 40 ? '#f59e0b' : '#10b981'

const RISK_LABEL = (score) =>
  score >= 70 ? 'HIGH' : score >= 40 ? 'MEDIUM' : 'LOW'

const STATUS_BADGE = {
  active:    { bg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30', label: 'Active' },
  paused:    { bg: 'bg-amber-500/15 text-amber-400 border-amber-500/30',       label: 'Paused' },
  inherited: { bg: 'bg-slate-500/15 text-slate-400 border-slate-500/30',       label: 'Inherited' },
}

function RiskBadge({ score }) {
  return (
    <span
      className="text-xs font-bold px-2 py-0.5 rounded-full border"
      style={{
        color: RISK_COLOR(score),
        borderColor: RISK_COLOR(score) + '50',
        backgroundColor: RISK_COLOR(score) + '15',
      }}
    >
      {score} · {RISK_LABEL(score)}
    </span>
  )
}

function TierBadge({ tier }) {
  const colors = ['', 'bg-blue-500/20 text-blue-300', 'bg-purple-500/20 text-purple-300', 'bg-indigo-500/20 text-indigo-300']
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${colors[tier] || 'bg-slate-500/20 text-slate-300'}`}>
      Tier {tier}
    </span>
  )
}

// ── Add Supplier Modal ────────────────────────────────────────────────────────

function AddSupplierModal({ userEmail, userName, company, onClose, onAdded }) {
  const [query, setQuery] = useState('')
  const [industry, setIndustry] = useState('')
  const [results, setResults] = useState([])
  const [industries, setIndustries] = useState([])
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(null)

  const search = useCallback(async () => {
    if (!userEmail) return

    setLoading(true)
    try {
      const data = await searchCatalog(userEmail, query, industry, { name: userName, company })
      setResults(data.suppliers || [])
      setIndustries(data.industries || [])
    } catch {
      toast.error('Failed to load catalog', { id: 'catalog-load-error' })
    } finally {
      setLoading(false)
    }
  }, [userEmail, userName, company, query, industry])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      search()
    }, 250)

    return () => window.clearTimeout(timeoutId)
  }, [search])

  async function handleAdd(supplierId) {
    setAdding(supplierId)
    try {
      const data = await addToMyChain(userEmail, supplierId, { name: userName, company })
      toast.success(data.message || 'Hub added!')
      invalidateCompanyScope()
      onAdded()
      search()
    } catch (e) {
      toast.error(e.message || 'Failed to add hub')
    } finally {
      setAdding(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative bg-slate-900 border border-slate-700/60 rounded-2xl w-full max-w-2xl max-h-[80vh] flex flex-col shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-700/50">
          <div>
            <h2 className="text-white font-bold text-lg">Add Hub to Your Fleet</h2>
            <p className="text-slate-400 text-xs mt-0.5">
              Search the global hub catalog. Adding a hub also reveals connected routes and downstream nodes.
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Filters */}
        <div className="p-4 flex gap-3 border-b border-slate-700/30">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, country, industry…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              className="w-full bg-slate-800 border border-slate-600/50 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500/60"
            />
          </div>
          <select
            value={industry}
            onChange={e => setIndustry(e.target.value)}
            className="bg-slate-800 border border-slate-600/50 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500/60"
          >
            <option value="">All Industries</option>
            {industries.map(i => <option key={i} value={i}>{i}</option>)}
          </select>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading && results.length === 0 ? (
            <div className="flex items-center justify-center py-12 text-slate-500 gap-2">
              <RefreshCw size={16} className="animate-spin" /> Loading catalog…
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-12 text-slate-500">No hubs found</div>
          ) : results.map(s => (
            <div
              key={s.id}
              className="flex items-center gap-3 p-3 bg-slate-800/60 border border-slate-700/40 rounded-xl hover:border-slate-600/60 transition-colors"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-white font-semibold text-sm">{s.name}</span>
                  <TierBadge tier={s.tier} />
                  <RiskBadge score={s.riskScore} />
                </div>
                <div className="text-slate-400 text-xs mt-0.5 truncate">
                  {s.country} · {s.industry}
                </div>
              </div>
              {s.already_added ? (
                <span className="text-xs text-emerald-400 font-medium flex items-center gap-1">
                  <ShieldCheck size={13} /> In chain
                </span>
              ) : (
                <button
                  onClick={() => handleAdd(s.id)}
                  disabled={adding === s.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors"
                >
                  {adding === s.id ? <RefreshCw size={12} className="animate-spin" /> : <Plus size={12} />}
                  Add
                </button>
              )}
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  )
}

// ── Supplier Card ─────────────────────────────────────────────────────────────

function SupplierCard({ supplier, userEmail, onRefresh }) {
  const [busy, setBusy] = useState(false)
  const isDirect = supplier.chain_status !== 'inherited'

  async function togglePause() {
    setBusy(true)
    try {
      const newStatus = supplier.chain_status === 'paused' ? 'active' : 'paused'
      await updateChainSupplierStatus(supplier.id, userEmail, newStatus)
      toast.success(`Hub ${newStatus === 'paused' ? 'paused' : 'resumed'}`)
      invalidateCompanyScope()
      onRefresh()
    } catch (e) {
      toast.error(e.message || 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove() {
    if (!confirm(`Remove "${supplier.name}" from your chain?`)) return
    setBusy(true)
    try {
      await removeFromMyChain(supplier.id, userEmail)
      toast.success('Hub removed')
      invalidateCompanyScope()
      onRefresh()
    } catch (e) {
      toast.error(e.message || 'Remove failed')
    } finally {
      setBusy(false)
    }
  }

  const statusStyle = STATUS_BADGE[supplier.chain_status] || STATUS_BADGE.inherited

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={`glass-card p-4 flex flex-col gap-3 border transition-all ${
        supplier.chain_status === 'paused' ? 'opacity-60 border-amber-500/20' : 'border-slate-700/40'
      }`}
    >
      {/* Top row */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-white font-bold text-sm">{supplier.name}</span>
            <TierBadge tier={supplier.user_tier} />
          </div>
          <div className="text-slate-400 text-xs mt-0.5 flex items-center gap-1">
            <Globe size={11} /> {supplier.country} &nbsp;·&nbsp;
            <Building2 size={11} /> {supplier.industry}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${statusStyle.bg}`}>
            {statusStyle.label}
          </span>
        </div>
      </div>

      {/* Risk row */}
      <div className="flex items-center gap-3">
        <RiskBadge score={supplier.riskScore} />
        <div className="flex-1 h-1.5 bg-slate-700 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full"
            style={{ width: `${supplier.riskScore}%`, backgroundColor: RISK_COLOR(supplier.riskScore) }}
          />
        </div>
      </div>

      {/* Description */}
      {supplier.description && (
        <p className="text-slate-500 text-xs leading-relaxed">{supplier.description}</p>
      )}

      {/* Actions — only for direct (tier-1) suppliers */}
      {isDirect && (
        <div className="flex items-center gap-2 pt-1 border-t border-slate-700/40">
          <button
            onClick={togglePause}
            disabled={busy}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-amber-500/20 hover:text-amber-400 disabled:opacity-50 text-slate-300 text-xs font-medium rounded-lg transition-colors"
          >
            {supplier.chain_status === 'paused'
              ? <><PlayCircle size={13} /> Resume</>
              : <><PauseCircle size={13} /> Pause</>}
          </button>
          <button
            onClick={handleRemove}
            disabled={busy}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-700 hover:bg-red-500/20 hover:text-red-400 disabled:opacity-50 text-slate-300 text-xs font-medium rounded-lg transition-colors ml-auto"
          >
            <Trash2 size={13} /> Remove
          </button>
        </div>
      )}

      {!isDirect && (
        <div className="flex items-center gap-1.5 text-xs text-slate-500 pt-1 border-t border-slate-700/40">
          <Info size={11} />
          Inherited from upstream network — manage from their direct hub
        </div>
      )}
    </motion.div>
  )
}

// ── Main Page ────────────────────────────────────────────────────────────────

export default function MyChain() {
  const { user } = useAuth()
  const userEmail = user?.email
  const userName = user?.name || ''
  const company = user?.company || ''
  const profile = useMemo(() => ({ name: userName, company }), [userName, company])
  const companyName = user?.company || 'Your Company'

  const [chain, setChain] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [tierFilter, setTierFilter] = useState('all')

  const load = useCallback(async () => {
    if (!userEmail) return

    setLoading(true)
    try {
      const data = await getMyChain(userEmail, profile)
      setChain(data)
    } catch (e) {
      toast.error('Failed to load your transit fleet', { id: 'chain-load-error' })
    } finally {
      setLoading(false)
    }
  }, [userEmail, profile])

  useEffect(() => { load() }, [load])

  const suppliers = chain?.suppliers || []
  const links = chain?.links || []
  const directIds = new Set(chain?.direct_supplier_ids || [])

  const tiers = [...new Set(suppliers.map(s => s.user_tier))].sort()

  const filtered = tierFilter === 'all'
    ? suppliers
    : suppliers.filter(s => s.user_tier === Number(tierFilter))

  const directCount  = suppliers.filter(s => directIds.has(s.id)).length
  const pausedCount  = suppliers.filter(s => s.chain_status === 'paused').length
  const maxTier      = tiers.length > 0 ? Math.max(...tiers) : 0
  const avgRisk      = suppliers.length
    ? Math.round(suppliers.reduce((a, s) => a + s.riskScore, 0) / suppliers.length)
    : 0

  if (!userEmail) {
    return (
      <div className="flex items-center justify-center h-64 text-slate-400">
        Please sign in to manage your transit fleet.
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Network size={24} className="text-blue-400" />
            My Transit Fleet
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Viewing as <span className="text-blue-400 font-semibold">{companyName}</span>
            {suppliers.length > 0 && ` · ${suppliers.length} hub${suppliers.length !== 1 ? 's' : ''} across ${maxTier} tier${maxTier !== 1 ? 's' : ''}`}
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold rounded-xl transition-colors shadow-lg shadow-blue-500/20"
        >
          <Plus size={16} /> Add Hub
        </button>
      </div>

      {loading ? (
        <div className="space-y-6 animate-pulse">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1,2,3,4].map(i => <Sk.StatCard key={i} />)}
          </div>
          <div className="glass-card p-5 space-y-4">
            <div className="flex gap-2">
              <Sk.Bar w="w-24" h="h-8" className="rounded-full" />
              <Sk.Bar w="w-24" h="h-8" className="rounded-full" />
            </div>
            <Sk.Card className="border-0 shadow-none bg-slate-800/30 p-0">
              <table className="w-full">
                <tbody>{[1,2,3,4,5].map(i => <Sk.TableRow key={i} cols={6} />)}</tbody>
              </table>
            </Sk.Card>
          </div>
        </div>
      ) : suppliers.length === 0 ? (
        /* ── Empty State ── */
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center justify-center py-24 text-center gap-6"
        >
          <div className="w-24 h-24 rounded-3xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
            <Network size={40} className="text-blue-400" />
          </div>
          <div>
            <h2 className="text-white text-xl font-bold mb-2">No hubs in your fleet yet</h2>
            <p className="text-slate-400 max-w-md text-sm leading-relaxed">
              Add your key transit hubs to start building your logistics network.
              We'll automatically map connected routes — giving you
              full multi-tier visibility.
            </p>
          </div>
          <div className="bg-slate-800/60 border border-slate-700/50 rounded-xl p-4 max-w-sm text-left text-xs text-slate-400 space-y-1.5">
            <p className="text-slate-300 font-semibold mb-2 flex items-center gap-1.5"><Info size={12} /> How it works</p>
            <p>🏭 You add <strong className="text-white">Port X</strong> as your primary hub (Tier 1)</p>
            <p>🔗 We detect <strong className="text-white">DC Y</strong> connects to X (Tier 2)</p>
            <p>✈️ And <strong className="text-white">Airport Z</strong> feeds cargo to Y (Tier 3)</p>
            <p>📊 Full route risk chain visible instantly</p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl transition-colors shadow-lg shadow-blue-500/25"
          >
            <Plus size={18} /> Add Your First Hub
          </button>
        </motion.div>
      ) : (
        <>
          {/* Stats row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Direct Hubs', value: directCount, sub: 'Tier 1 (you manage)', color: 'text-blue-400' },
              { label: 'Total Network', value: suppliers.length, sub: `Across ${maxTier} tiers`, color: 'text-cyan-400' },
              { label: 'Paused Hubs', value: pausedCount, sub: 'Temporarily halted', color: 'text-amber-400' },
              { label: 'Avg Network Risk', value: avgRisk, sub: avgRisk >= 70 ? 'HIGH — review network' : avgRisk >= 40 ? 'MEDIUM' : 'LOW — healthy network', color: avgRisk >= 70 ? 'text-red-400' : avgRisk >= 40 ? 'text-amber-400' : 'text-emerald-400' },
            ].map(stat => (
              <div key={stat.label} className="stat-card">
                <div className="text-slate-400 text-xs font-medium">{stat.label}</div>
                <div className={`text-3xl font-bold ${stat.color}`}>{stat.value}</div>
                <div className="text-xs text-slate-500">{stat.sub}</div>
              </div>
            ))}
          </div>

          {/* Tier filter + chain link info */}
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-slate-400 text-xs">Filter by tier:</span>
              {['all', ...tiers.map(String)].map(t => (
                <button
                  key={t}
                  onClick={() => setTierFilter(t)}
                  className={`px-3 py-1 text-xs rounded-lg font-medium transition-colors ${
                    tierFilter === t
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  {t === 'all' ? 'All' : `Tier ${t}`}
                </button>
              ))}
            </div>
            <div className="text-slate-500 text-xs flex items-center gap-1.5">
              <Layers size={12} />
              {links.length} transit route link{links.length !== 1 ? 's' : ''} detected
            </div>
          </div>

          {/* Supplier grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            <AnimatePresence>
              {filtered.map(s => (
                <SupplierCard
                  key={s.id}
                  supplier={s}
                  userEmail={userEmail}
                  onRefresh={load}
                />
              ))}
            </AnimatePresence>
          </div>

          {/* Chain links visualization hint */}
          {links.length > 0 && (
            <div className="glass-card p-4 border border-slate-700/40">
              <h3 className="text-white font-semibold text-sm mb-3 flex items-center gap-2">
                <Network size={15} className="text-blue-400" /> Detected Transit Route Links
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {links.map((l, i) => {
                  const src = suppliers.find(s => s.id === l.source)
                  const tgt = suppliers.find(s => s.id === l.target)
                  if (!src || !tgt) return null
                  return (
                    <div key={i} className="flex items-center gap-2 text-xs text-slate-400 bg-slate-800/40 rounded-lg px-3 py-2">
                      <span className="text-blue-300 font-medium truncate max-w-[120px]">{src.name}</span>
                      <span className="text-slate-600">→</span>
                      <span className="text-purple-300 font-medium truncate max-w-[120px]">{tgt.name}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Add Supplier Modal */}
      <AnimatePresence>
        {showModal && (
          <AddSupplierModal
            userEmail={userEmail}
            userName={userName}
            company={company}
            onClose={() => setShowModal(false)}
            onAdded={load}
          />
        )}
      </AnimatePresence>
    </div>
  )
}
