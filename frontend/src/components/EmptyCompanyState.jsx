import { Link } from 'react-router-dom'
import { Network, Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function EmptyCompanyState({
  title = 'No transit network data yet',
  subtitle = 'Start by adding your first hub. All analytics tabs will populate automatically once your network is set up.',
}) {
  const { user } = useAuth()

  return (
    <div className="flex flex-col items-center justify-center py-24 text-center gap-6">
      <div className="w-24 h-24 rounded-3xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
        <Network size={40} className="text-blue-400" />
      </div>
      <div>
        <h2 className="text-white text-2xl font-bold mb-2">
          {title}{user?.company ? ` · ${user.company}` : ''}
        </h2>
        <p className="text-slate-400 max-w-xl text-sm leading-relaxed">{subtitle}</p>
      </div>
      <Link
        to="/my-chain"
        className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl transition-colors shadow-lg shadow-blue-500/25"
      >
        <Plus size={18} /> Add Hubs
      </Link>
    </div>
  )
}
