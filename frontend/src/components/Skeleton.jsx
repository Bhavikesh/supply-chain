/**
 * Shared skeleton / shimmer building blocks.
 * Usage: import { Sk } from '../components/Skeleton'
 *
 * <Sk.Row />         — a thin horizontal bar (text line)
 * <Sk.Card>...</Sk.Card>  — glass card wrapper with pulse
 * <Sk.StatCard />    — stat metric card
 * <Sk.TableRow />    — one table row
 * <Sk.ChartBox />    — chart placeholder
 */

const pulse = 'animate-pulse'

/* ── primitive ── */
export const Bar = ({ w = 'w-full', h = 'h-4', className = '' }) => (
  <div className={`${h} ${w} rounded bg-slate-700/60 ${className}`} />
)

/* ── a single shimmer line ── */
export const Row = ({ w = 'w-full', thin = false }) => (
  <Bar w={w} h={thin ? 'h-3' : 'h-4'} />
)

/* ── glass card wrapper that adds the pulse ── */
export const Card = ({ children, className = '' }) => (
  <div className={`glass-card p-5 space-y-3 ${pulse} ${className}`}>
    {children}
  </div>
)

/* ── 4-grid stat card ── */
export const StatCard = () => (
  <div className={`stat-card ${pulse}`}>
    <Bar w="w-20" h="h-3" className="mb-2" />
    <Bar w="w-12" h="h-7" />
    <Bar w="w-16" h="h-3" className="mt-1" />
  </div>
)

/* ── one table row ── */
export const TableRow = ({ cols = 5 }) => (
  <tr>
    {Array.from({ length: cols }).map((_, i) => (
      <td key={i} className="py-3">
        <Bar w="w-3/4" h="h-3" className={`${pulse}`} />
      </td>
    ))}
  </tr>
)

/* ── chart area placeholder ── */
export const ChartBox = ({ h = 'h-52', className = '' }) => (
  <div className={`${h} rounded-xl bg-slate-800/60 ${pulse} ${className}`} />
)

/* ── alert card ── */
export const AlertCard = () => (
  <div className={`glass-card p-4 border-l-4 border-l-slate-700 ${pulse}`}>
    <div className="flex items-start gap-3">
      <Bar w="w-5" h="h-5" className="rounded-full mt-0.5 flex-shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="flex gap-2">
          <Bar w="w-16" h="h-4" className="rounded-full" />
          <Bar w="w-20" h="h-4" className="rounded-full" />
          <Bar w="w-24" h="h-4" className="rounded-full" />
        </div>
        <Bar w="w-3/4" />
        <Bar w="w-full" h="h-3" />
        <Bar w="w-5/6" h="h-3" />
      </div>
    </div>
  </div>
)

/* named export object for convenient dot-notation */
export const Sk = { Bar, Row, Card, StatCard, TableRow, ChartBox, AlertCard }
export default Sk
