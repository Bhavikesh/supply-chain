import React, { useEffect, useMemo, useState } from 'react'
import { getRiskColor } from '../lib/riskUtils'
import useApi from '../hooks/useApi'
import { getSupplierAlternatives } from '../lib/api'
import useCompanyScope from '../hooks/useCompanyScope'
import { getScopedAlternatives } from '../lib/companyScope'
import { MapContainer, TileLayer, Marker, Polyline, Popup, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'

const targetIcon = L.divIcon({
  className: 'custom-div-icon',
  html: `<div style="background-color: #ef4444; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 10px rgba(239, 68, 68, 0.8);"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7]
})

const altIcon = L.divIcon({
  className: 'custom-div-icon',
  html: `<div style="background-color: #10b981; width: 14px; height: 14px; border-radius: 50%; border: 2px solid white; box-shadow: 0 0 10px rgba(16, 185, 129, 0.8);"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7]
})

const downstreamIcon = L.divIcon({
  className: 'custom-div-icon',
  html: `<div style="background-color: #f59e0b; width: 10px; height: 10px; border-radius: 50%; border: 2px solid white;"></div>`,
  iconSize: [10, 10],
  iconAnchor: [5, 5]
})

const upstreamIcon = L.divIcon({
  className: 'custom-div-icon',
  html: `<div style="background-color: #8b5cf6; width: 10px; height: 10px; border-radius: 50%; border: 2px solid white;"></div>`,
  iconSize: [10, 10],
  iconAnchor: [5, 5]
})

function ChangeView({ center, zoom }) {
  const map = useMap()
  useEffect(() => {
    map.flyTo(center, zoom, { duration: 1.5 })
  }, [center, zoom, map])
  return null
}

export default function AlternativeSuppliers() {
  const { suppliers: scopedSuppliers } = useCompanyScope()
  const { data: alternativesData, loading } = useApi(getSupplierAlternatives, [])

  const scopedAlternativeGroups = useMemo(
    () => getScopedAlternatives(alternativesData?.alternatives ?? [], scopedSuppliers),
    [alternativesData?.alternatives, scopedSuppliers]
  )
  const [selectedGroup, setSelectedGroup] = useState(scopedAlternativeGroups[0] || null)

  useEffect(() => {
    if (!selectedGroup || !scopedAlternativeGroups.find((group) => group.id === selectedGroup.id)) {
      setSelectedGroup(scopedAlternativeGroups[0] || null)
    }
  }, [scopedAlternativeGroups, selectedGroup])

  const getCostColor = (cost) => {
    if (cost > 130) return 'text-amber-400'
    if (cost > 110) return 'text-blue-400'
    return 'text-emerald-400'
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="glass-card p-5 h-20 border-l-4 border-l-blue-500 bg-slate-800/50" />
        <div className="flex gap-3">
          {[1,2,3].map(i => <div key={i} className="glass-card px-4 py-3 w-40 h-16 bg-slate-800/50" />)}
        </div>
        <div className="glass-card p-5 h-32 bg-slate-800/50" />
        <div className="glass-card overflow-hidden">
          <div className="p-4 space-y-3">
            {[1,2,3,4,5].map(i => (
              <div key={i} className="flex gap-4 items-center">
                <div className="h-4 w-6 rounded bg-slate-700" />
                <div className="h-4 w-32 rounded bg-slate-700" />
                <div className="h-4 w-24 rounded bg-slate-800" />
                <div className="h-4 w-16 rounded bg-slate-800" />
                <div className="h-4 w-20 rounded bg-slate-700" />
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-3">
          {[1,2,3,4].map(i => <div key={i} className="glass-card p-4 h-24 bg-slate-800/50" />)}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="glass-card p-5 border-l-4 border-l-blue-500">
        <h2 className="font-bold text-white text-base mb-1">AI Route & Hub Recommendation Engine</h2>
        <p className="text-slate-400 text-sm">Intelligent backup hub and rerouting recommendations based on capacity, utilization, location, and AI-calculated congestion risk.</p>
      </div>

      {/* Supplier selector */}
      {scopedAlternativeGroups.length > 0 ? (
      <div className="flex gap-3">
        {scopedAlternativeGroups.map(group => {
          return (
            <button
              key={group.id}
              onClick={() => setSelectedGroup(group)}
              className={`glass-card px-4 py-3 text-left transition-all hover:bg-slate-700/40 ${selectedGroup?.id === group.id ? 'ring-2 ring-blue-500/50 bg-blue-500/5' : ''}`}
            >
              <div className="font-semibold text-sm text-slate-200">{group.targetSupplierName}</div>
              <div className="text-xs text-slate-500 mt-0.5">{group.alternatives.length} alternatives found</div>
            </button>
          )
        })}
      </div>
      ) : (
        <div className="glass-card p-10 text-center">
          <div className="text-3xl mb-2">🔎</div>
          <p className="text-slate-300 font-medium">No alternative recommendations yet</p>
          <p className="text-slate-500 text-sm mt-2">Add hubs that match known bottleneck nodes to get AI backup recommendations.</p>
        </div>
      )}

      {/* Target supplier info */}
      {selectedGroup && (() => {
        const target = scopedSuppliers.find(s => s.id === selectedGroup.targetSupplierId)
        if (!target) return null
        return (
          <div className="glass-card p-5 space-y-3">
            <div className="flex items-start gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs bg-red-500/20 text-red-400 border border-red-500/30 px-2 py-0.5 rounded-full font-semibold">Current Hub</span>
                  <span className="text-xs text-slate-500">{target.industry} · Tier {target.tier}</span>
                </div>
                <h3 className="text-lg font-bold text-white">{target.name}</h3>
                <p className="text-sm text-slate-400">{target.country}</p>
              </div>
              <div className="ml-auto text-right">
                <div className="text-3xl font-black" style={{ color: getRiskColor(target.riskScore) }}>{target.riskScore}</div>
                <div className="text-xs text-slate-500">Risk Score</div>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: 'Geopolitical', value: target.geopoliticalRisk },
                { label: 'Disaster', value: target.disasterRisk },
                { label: 'Transport', value: target.transportRisk },
                { label: 'Financial Stability', value: target.financialStability, inverted: true },
              ].map(item => (
                <div key={item.label} className="bg-slate-700/30 rounded-lg p-3">
                  <div className="text-xs text-slate-500 mb-1">{item.label}</div>
                  <div className="text-lg font-bold" style={{ color: item.inverted ? '#10b981' : getRiskColor(item.value) }}>
                    {item.value}
                  </div>
                  <div className="risk-bar mt-1">
                    <div className="risk-bar-fill" style={{
                      width: `${item.value}%`,
                      backgroundColor: item.inverted ? '#10b981' : getRiskColor(item.value)
                    }}></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })()}

      {/* Rerouting Map */}
      {selectedGroup && selectedGroup.targetHubLat && (
        <div className="glass-card p-1 h-[350px] overflow-hidden relative z-0 mt-4 rounded-xl">
          <MapContainer 
            center={[selectedGroup.targetHubLat, selectedGroup.targetHubLng]} 
            zoom={3} 
            style={{ height: '100%', width: '100%', borderRadius: '0.6rem' }}
          >
            <TileLayer
              url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
            />
            
            <ChangeView center={[selectedGroup.targetHubLat, selectedGroup.targetHubLng]} zoom={3} />
            
            <Marker position={[selectedGroup.targetHubLat, selectedGroup.targetHubLng]} icon={targetIcon}>
              <Popup className="dark-popup">
                <div className="text-slate-800 font-bold">{selectedGroup.targetSupplierName}</div>
                <div className="text-red-500 font-semibold text-xs">Current Hub</div>
              </Popup>
            </Marker>

            {selectedGroup.alternatives.map((alt, idx) => {
              if (alt.lat && alt.lng) {
                return (
                  <React.Fragment key={alt.name}>
                    <Polyline 
                      positions={[
                        [selectedGroup.targetHubLat, selectedGroup.targetHubLng],
                        [alt.lat, alt.lng]
                      ]} 
                      pathOptions={{ color: idx === 0 ? '#3b82f6' : '#64748b', dashArray: '5, 5', weight: 2, opacity: 0.7 }} 
                    />
                    <Marker position={[alt.lat, alt.lng]} icon={altIcon}>
                      <Popup className="dark-popup">
                        <div className="text-slate-800 font-bold">{alt.name}</div>
                        <div className="text-emerald-600 font-semibold text-xs">Rank: {idx + 1} Alternative</div>
                      </Popup>
                    </Marker>
                    {/* Downstream routes ONLY for top recommendation */}
                    {idx === 0 && alt.downstream_nodes?.map((downNode) => (
                      <React.Fragment key={downNode.name}>
                        <Polyline 
                          positions={[
                            [alt.lat, alt.lng],
                            [downNode.lat, downNode.lng]
                          ]} 
                          pathOptions={{ color: '#f59e0b', dashArray: '3, 6', weight: 1.5, opacity: 0.6 }} 
                        />
                        <Marker position={[downNode.lat, downNode.lng]} icon={downstreamIcon}>
                          <Popup className="dark-popup">
                            <div className="text-slate-800 font-bold">{downNode.name}</div>
                            <div className="text-amber-500 font-semibold text-xs">Downstream Destination</div>
                          </Popup>
                        </Marker>
                      </React.Fragment>
                    ))}
                    {/* Upstream routes ONLY for top recommendation */}
                    {idx === 0 && alt.upstream_nodes?.map((upNode) => (
                      <React.Fragment key={'up'+upNode.name}>
                        <Polyline 
                          positions={[
                            [upNode.lat, upNode.lng],
                            [alt.lat, alt.lng]
                          ]} 
                          pathOptions={{ color: '#8b5cf6', dashArray: '3, 6', weight: 1.5, opacity: 0.6 }} 
                        />
                        <Marker position={[upNode.lat, upNode.lng]} icon={upstreamIcon}>
                          <Popup className="dark-popup">
                            <div className="text-slate-800 font-bold">{upNode.name}</div>
                            <div className="text-purple-500 font-semibold text-xs">Upstream Origin</div>
                          </Popup>
                        </Marker>
                      </React.Fragment>
                    ))}
                  </React.Fragment>
                )
              }
              return null
            })}
          </MapContainer>
        </div>
      )}

      {/* Alternatives */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="section-title">Recommended Alternatives</h3>
          <span className="text-xs text-slate-500">Ranked by AI recommendation score</span>
        </div>

        <div className="glass-card overflow-hidden">
          <table className="data-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Supplier</th>
                <th>Country</th>
                <th>Relative Cost</th>
                <th>Risk Score</th>
                <th>Delivery Time</th>
                <th>Reliability</th>
                <th>Transit Risk</th>
                <th>AI Score</th>
                <th>Notes</th>
              </tr>
            </thead>
            <tbody>
              {selectedGroup?.alternatives?.map((alt, i) => {
                const aiScore = Math.round(
                  (alt.reliabilityScore * 0.35) +
                  ((100 - alt.riskScore) * 0.35) +
                  ((140 - alt.costIndex) * 0.15) +
                  ((16 - alt.deliveryWeeks) * 0.15 * 4)
                )
                return (
                  <tr key={alt.name}>
                    <td>
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                        i === 0 ? 'bg-blue-500/30 text-blue-400' : 'bg-slate-700 text-slate-400'
                      }`}>
                        {i + 1}
                      </div>
                    </td>
                    <td>
                      <div className="font-medium text-slate-200">{alt.name}</div>
                      {i === 0 && <div className="text-xs text-blue-400 font-medium">⭐ Top Recommendation</div>}
                    </td>
                    <td><span className="text-sm text-slate-400">{alt.country}</span></td>
                    <td>
                      <span className={`text-sm font-bold ${getCostColor(alt.costIndex)}`}>
                        {alt.costIndex}%
                      </span>
                      <div className="text-xs text-slate-600">of base</div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="w-12 risk-bar">
                          <div className="risk-bar-fill" style={{ width: `${alt.riskScore}%`, backgroundColor: getRiskColor(alt.riskScore) }}></div>
                        </div>
                        <span className="text-xs font-bold" style={{ color: getRiskColor(alt.riskScore) }}>{alt.riskScore}</span>
                      </div>
                    </td>
                    <td>
                      <span className="text-sm text-slate-300 font-medium">{alt.deliveryWeeks}w</span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="w-12 risk-bar">
                          <div className="risk-bar-fill bg-blue-500" style={{ width: `${alt.reliabilityScore}%` }}></div>
                        </div>
                        <span className="text-xs text-blue-400 font-medium">{alt.reliabilityScore}%</span>
                      </div>
                    </td>
                    <td>
                      <span className={`text-xs font-semibold ${
                        alt.transitRisk === 'LOW' ? 'text-emerald-400' :
                        alt.transitRisk === 'MEDIUM' ? 'text-amber-400' :
                        'text-red-400'
                      }`}>
                        {alt.transitRisk}
                      </span>
                    </td>
                    <td>
                      <span className={`text-sm font-bold ${aiScore >= 70 ? 'text-emerald-400' : aiScore >= 50 ? 'text-blue-400' : 'text-amber-400'}`}>
                        {aiScore}
                      </span>
                    </td>
                    <td className="text-xs text-slate-500 max-w-36">{alt.notes}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recommendation factors */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { factor: 'Cost Index', weight: '15%', desc: 'Relative transit cost vs current hub', color: 'text-amber-400' },
          { factor: 'Risk Score', weight: '35%', desc: 'AI-calculated congestion/disruption risk', color: 'text-red-400' },
          { factor: 'Reliability', weight: '35%', desc: 'Historical throughput performance', color: 'text-blue-400' },
          { factor: 'Transit Time', weight: '15%', desc: 'Route duration to destination', color: 'text-emerald-400' },
        ].map(f => (
          <div key={f.factor} className="glass-card p-4">
            <div className={`text-lg font-bold ${f.color}`}>{f.weight}</div>
            <div className="text-sm font-semibold text-slate-200 mt-1">{f.factor}</div>
            <div className="text-xs text-slate-500 mt-1">{f.desc}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
