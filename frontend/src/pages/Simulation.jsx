import { useEffect, useMemo, useState, useRef } from 'react'
import * as d3 from 'd3'
import useApi from '../hooks/useApi'
import { getSimulationNetwork, getSimulationScenarios, runSimulationAPI } from '../lib/api'
import Sk from '../components/Skeleton'

const STATUS_COLORS = {
  normal: '#22c55e',
  risk: '#facc15',
  affected: '#fb923c',
  failed: '#ef4444',
}

const TYPE_LABEL = {
  supplier: 'Supplier',
  manufacturer: 'Manufacturer',
  distributor: 'Distributor',
  retailer: 'Retailer',
}

function buildForceLayout(nodes, edges, width, height) {
  const simNodes = nodes.map((node) => ({ ...node }))
  const simEdges = edges.map((edge) => ({
    source: edge.source_node,
    target: edge.target_node,
    transport_time: edge.transport_time,
  }))

  const simulation = d3
    .forceSimulation(simNodes)
    .force('link', d3.forceLink(simEdges).id((d) => d.id).distance(140).strength(0.65))
    .force('charge', d3.forceManyBody().strength(-340))
    .force('center', d3.forceCenter(width / 2, height / 2))
    .force('collision', d3.forceCollide().radius(38))

  for (let i = 0; i < 220; i += 1) simulation.tick()
  simulation.stop()

  return {
    nodes: simNodes.map((n) => ({ ...n, x: n.x, y: n.y })),
    edges: simEdges.map((e) => ({ ...e })),
  }
}

export default function Simulation() {
  const svgRef = useRef(null)
  const gRef = useRef(null)
  const [selectedScenarioId, setSelectedScenarioId] = useState('')
  const [selectedFailedNodeId, setSelectedFailedNodeId] = useState('')
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState(null)
  const [displayStatusByNode, setDisplayStatusByNode] = useState({})
  const [rippleStep, setRippleStep] = useState(0)

  const { data: networkData, loading: loadingNetwork } = useApi(getSimulationNetwork, [])
  const { data: scenarioData } = useApi(getSimulationScenarios, [])

  const nodes = networkData?.nodes ?? []
  const edges = networkData?.edges ?? []
  const scenarios = scenarioData?.scenarios ?? []

  const supplierNodes = useMemo(
    () => nodes,
    [nodes]
  )

  useEffect(() => {
    if (!selectedFailedNodeId && supplierNodes.length > 0) {
      setSelectedFailedNodeId(supplierNodes[0].id)
    }
  }, [supplierNodes, selectedFailedNodeId])

  const selectedScenario = useMemo(
    () => scenarios.find((scenario) => scenario.id === selectedScenarioId) || null,
    [scenarios, selectedScenarioId]
  )

  useEffect(() => {
    if (selectedScenario?.supplierId) {
      setSelectedFailedNodeId(selectedScenario.supplierId)
    }
  }, [selectedScenario])

  const layout = useMemo(() => {
    if (!nodes.length) return { nodes: [], edges: [] }
    return buildForceLayout(nodes, edges, 960, 520)
  }, [nodes, edges])

  const nodeMap = useMemo(
    () => Object.fromEntries(nodes.map((node) => [node.id, node])),
    [nodes]
  )

  const stateMap = useMemo(
    () => Object.fromEntries((result?.node_states ?? []).map((state) => [state.id, state])),
    [result?.node_states]
  )

  useEffect(() => {
    if (!nodes.length) return
    setDisplayStatusByNode(Object.fromEntries(nodes.map((node) => {
      const baseStatus = node.status === 'congested' ? 'risk' : node.status === 'disrupted' ? 'failed' : 'normal'
      return [node.id, baseStatus]
    })))
  }, [nodes])

  useEffect(() => {
    if (!result || !nodes.length) return

    const failedNodeId = result.failed_node?.id
    const waves = result.ripple_waves ?? []
    const simulationStates = Object.fromEntries((result.node_states ?? []).map((item) => [item.id, item.status]))

    setRippleStep(0)
    setDisplayStatusByNode((current) => {
      const next = { ...current }
      nodes.forEach((node) => {
        const baseStatus = node.status === 'congested' ? 'risk' : node.status === 'disrupted' ? 'failed' : 'normal'
        next[node.id] = node.id === failedNodeId ? 'failed' : baseStatus
      })
      return next
    })

    let waveIndex = 0
    const intervalId = window.setInterval(() => {
      if (waveIndex >= waves.length) {
        window.clearInterval(intervalId)
        return
      }

      const wave = waves[waveIndex]
      setRippleStep(wave.step)
      setDisplayStatusByNode((current) => {
        const next = { ...current }
        wave.node_ids.forEach((nodeId) => {
          next[nodeId] = simulationStates[nodeId] || 'affected'
        })
        return next
      })

      waveIndex += 1
    }, 700)

    return () => window.clearInterval(intervalId)
  }, [result, nodes])

  useEffect(() => {
    if (!svgRef.current || !gRef.current) return
    const zoom = d3.zoom()
      .scaleExtent([0.1, 4])
      .on('zoom', (e) => {
        d3.select(gRef.current).attr('transform', e.transform)
      })
    d3.select(svgRef.current).call(zoom)
  }, [layout])

  // ── Skeleton while network loads ──────────────────────────────────
  if (loadingNetwork && nodes.length === 0) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="glass-card p-5 h-16 border-l-4 border-l-purple-500 bg-slate-800/50" />
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
          <div className="space-y-3">
            <Sk.Card className="h-56" />
            <Sk.Card className="h-32" />
          </div>
          <div className="xl:col-span-3 space-y-4">
            <Sk.Card><Sk.ChartBox h="h-[520px]" /></Sk.Card>
            <div className="grid grid-cols-5 gap-3">
              {[1,2,3,4,5].map(i=><Sk.StatCard key={i}/>)}
            </div>
          </div>
        </div>
      </div>
    )
  }

  async function runSimulation() {
    if (!selectedFailedNodeId) return
    setRunning(true)
    setResult(null)
    setRippleStep(0)
    try {
      const data = await runSimulationAPI({ failed_node_id: selectedFailedNodeId })
      setResult(data)
    } catch {
      setResult(null)
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="glass-card p-5 border-l-4 border-l-purple-500">
        <h2 className="font-bold text-white text-base mb-1">Transit Network Failure Simulation</h2>
        <p className="text-slate-400 text-sm">
          Simulate a hub failure and watch disruption ripple through Hub, Manufacturer, Distributor, and Retailer nodes.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-4">
        <div className="space-y-3 xl:col-span-1">
          <div className="glass-card p-4 space-y-3">
            <h3 className="section-title">Simulation Control Panel</h3>

            <div>
              <label className="text-xs text-slate-400">Preset Scenario</label>
              <select
                value={selectedScenarioId}
                onChange={(e) => setSelectedScenarioId(e.target.value)}
                className="input-field w-full mt-1"
              >
                <option value="">Choose a preset (optional)</option>
                {scenarios.map((scenario) => (
                  <option key={scenario.id} value={scenario.id}>{scenario.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-400">Failed Hub Node</label>
              <select
                value={selectedFailedNodeId}
                onChange={(e) => setSelectedFailedNodeId(e.target.value)}
                className="input-field w-full mt-1"
              >
                {supplierNodes.map((node) => (
                  <option key={node.id} value={node.id}>{node.name}</option>
                ))}
              </select>
            </div>

            <button
              onClick={runSimulation}
              disabled={!selectedFailedNodeId || running}
              className="btn-primary w-full justify-center"
            >
              {running ? 'Running...' : 'Simulate Hub Failure'}
            </button>

            {result && (
              <div className="text-xs text-slate-400">
                Ripple Step: <span className="text-blue-300 font-semibold">{rippleStep || '-'}</span>
              </div>
            )}
          </div>

          <div className="glass-card p-4 space-y-2">
            <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Status Legend</h4>
            {Object.entries(STATUS_COLORS).map(([status, color]) => (
              <div key={status} className="flex items-center gap-2 text-xs text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                <span className="capitalize">{status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4 xl:col-span-3">
          <div className="glass-card p-3 overflow-x-auto">
            {loadingNetwork ? (
              <div className="h-[540px] flex items-center justify-center text-slate-500 text-sm">Loading transit network...</div>
            ) : (
              <svg ref={svgRef} viewBox="0 0 960 520" className="min-w-[900px] w-full h-[520px] cursor-move">
                <defs>
                  <marker id="edgeArrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerUnits="strokeWidth">
                    <path d="M0,0 L0,6 L9,3 z" fill="#334155" />
                  </marker>
                </defs>
                <g ref={gRef}>

                {layout.edges.map((edge, idx) => {
                  const source = layout.nodes.find((node) => node.id === edge.source.id || node.id === edge.source)
                  const target = layout.nodes.find((node) => node.id === edge.target.id || node.id === edge.target)
                  if (!source || !target) return null

                  return (
                    <g key={`${source.id}-${target.id}-${idx}`}>
                      <line
                        x1={source.x}
                        y1={source.y}
                        x2={target.x}
                        y2={target.y}
                        stroke="#334155"
                        strokeWidth="2"
                        markerEnd="url(#edgeArrow)"
                      />
                      <text
                        x={(source.x + target.x) / 2}
                        y={(source.y + target.y) / 2 - 8}
                        fill="#94a3b8"
                        fontSize="11"
                        fontWeight="700"
                        textAnchor="middle"
                        stroke="#020617"
                        strokeWidth="3"
                        paintOrder="stroke"
                      >
                        {edge.transport_time}d
                      </text>
                    </g>
                  )
                })}

                {layout.nodes.map((node) => {
                  const currentStatus = displayStatusByNode[node.id] || 'normal'
                  const color = STATUS_COLORS[currentStatus]
                  return (
                    <g key={node.id}>
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r="22"
                        fill={color}
                        fillOpacity="1"
                        stroke="#0f172a"
                        strokeWidth="3"
                        style={{ filter: 'drop-shadow(0px 4px 8px rgba(0,0,0,0.4))' }}
                      />
                      <text 
                        x={node.x} 
                        y={node.y - 30} 
                        fill="#94a3b8" 
                        fontSize="10" 
                        fontWeight="700" 
                        textAnchor="middle"
                        stroke="#020617"
                        strokeWidth="3"
                        paintOrder="stroke"
                      >
                        {TYPE_LABEL[node.type] || node.type}
                      </text>
                      <text 
                        x={node.x} 
                        y={node.y + 40} 
                        fill="#f8fafc" 
                        fontSize="12" 
                        fontWeight="800" 
                        textAnchor="middle"
                        stroke="#020617"
                        strokeWidth="4"
                        paintOrder="stroke"
                        style={{ filter: 'drop-shadow(0px 2px 4px rgba(0,0,0,0.6))' }}
                      >
                        {node.name.length > 22 ? `${node.name.slice(0, 22)}...` : node.name}
                      </text>
                    </g>
                  )
                })}
                </g>
              </svg>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="glass-card p-4 border-l-2 border-l-red-500">
              <div className="text-xs text-slate-400">Failed Hub</div>
              <div className="text-sm font-semibold text-red-400 mt-1">{result?.failed_node?.name || '-'}</div>
            </div>
            <div className="glass-card p-4 border-l-2 border-l-orange-500">
              <div className="text-xs text-slate-400">Affected Nodes</div>
              <div className="text-2xl font-black text-orange-400 mt-1">{result?.affected_nodes?.length ?? 0}</div>
            </div>
            <div className="glass-card p-4 border-l-2 border-l-amber-500">
              <div className="text-xs text-slate-400">Affected Shipments</div>
              <div className="text-2xl font-black text-amber-400 mt-1">{result?.affected_products_count ?? 0}</div>
            </div>
            <div className="glass-card p-4 border-l-2 border-l-blue-500">
              <div className="text-xs text-slate-400">Estimated Delay</div>
              <div className="text-2xl font-black text-blue-400 mt-1">{result?.estimated_delay_days ?? 0}d</div>
            </div>
            <div className="glass-card p-4 border-l-2 border-l-purple-500">
              <div className="text-xs text-slate-400">Severity</div>
              <div className="text-xl font-black text-purple-400 mt-1">{result?.severity || '-'}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="glass-card p-4 space-y-2">
              <h3 className="section-title">Ripple Impact Log</h3>
              {result?.impact_summary?.length ? (
                result.impact_summary.map((line) => (
                  <div key={line} className="text-xs text-slate-300 bg-slate-800/50 rounded-md px-3 py-2">
                    {line}
                  </div>
                ))
              ) : (
                <p className="text-sm text-slate-500">Run a simulation to view impact summary.</p>
              )}
            </div>

            <div className="glass-card p-4 space-y-2">
              <h3 className="section-title">Affected Downstream Nodes</h3>
              {result?.affected_nodes?.length ? (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {result.affected_nodes.map((node) => {
                    const state = stateMap[node.id]
                    const status = displayStatusByNode[node.id] || state?.status || 'normal'
                    return (
                      <div key={node.id} className="flex items-center justify-between text-xs bg-slate-800/60 rounded-md px-3 py-2">
                        <div>
                          <div className="text-slate-200 font-medium">{node.name}</div>
                          <div className="text-slate-500">{TYPE_LABEL[node.type] || node.type} · {node.product}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold" style={{ color: STATUS_COLORS[status] }}>{status.toUpperCase()}</div>
                          <div className="text-slate-400">Delay {node.delay_days}d · Wave {node.wave}</div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No affected nodes yet.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
