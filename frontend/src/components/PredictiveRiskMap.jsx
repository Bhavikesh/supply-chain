import { MapContainer, TileLayer, CircleMarker, Tooltip } from 'react-leaflet'

function getRiskColor(probability) {
  if (probability >= 0.65) return '#ef4444'
  if (probability >= 0.4) return '#f59e0b'
  return '#10b981'
}

export default function PredictiveRiskMap({ suppliers = [] }) {
  if (!suppliers.length) {
    return <div className="h-[280px] flex items-center justify-center text-sm text-slate-500">No supplier coordinates available.</div>
  }

  const validSuppliers = suppliers.filter((supplier) => supplier.lat != null && supplier.lng != null)
  if (!validSuppliers.length) {
    return <div className="h-[280px] flex items-center justify-center text-sm text-slate-500">No supplier coordinates available.</div>
  }

  const avgLat = validSuppliers.reduce((sum, supplier) => sum + supplier.lat, 0) / validSuppliers.length
  const avgLng = validSuppliers.reduce((sum, supplier) => sum + supplier.lng, 0) / validSuppliers.length

  return (
    <div className="h-[280px] rounded-xl overflow-hidden border border-slate-700/40">
      <MapContainer center={[avgLat || 20, avgLng || 0]} zoom={2} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer
          attribution='&copy; OpenStreetMap contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {validSuppliers.map((supplier) => (
          <CircleMarker
            key={supplier.supplier_id}
            center={[supplier.lat, supplier.lng]}
            radius={8}
            pathOptions={{
              color: '#e2e8f0',
              weight: 1,
              fillColor: getRiskColor(supplier.disruption_probability),
              fillOpacity: 0.85,
            }}
          >
            <Tooltip direction="top">
              <div className="text-xs">
                <div className="font-semibold">{supplier.supplier_name}</div>
                <div>{supplier.country}</div>
                <div>Disruption risk: {supplier.disruption_probability_pct}%</div>
              </div>
            </Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  )
}