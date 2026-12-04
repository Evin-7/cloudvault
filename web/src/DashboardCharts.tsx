import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Dashboard } from './api'
import { LoadingState } from './ui/LoadingState'
import { Select } from './ui/Select'

const categoryColors = ['#6964d8', '#a39ff2', '#68b6a1', '#efb454', '#db8396']

export default function DashboardCharts({ data, loading, months, onMonthsChange }: {
  data?: Dashboard
  loading: boolean
  months: number
  onMonthsChange: (months: number) => void
}) {
  const [today] = useState(() => new Date())
  const activity = useMemo(() => {
    const firstMonth = new Date(today.getFullYear(), today.getMonth() - months + 1, 1)
    return Array.from({ length: months }, (_, index) => {
      const date = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1)
      const label = date.toLocaleString('en-US', { month: 'short' })
      return { month: label, count: data?.monthlyUploads.find((item) => item.month === label)?.count ?? 0 }
    })
  }, [data, months, today])

  return <div className="dashboard-grid">
    <section className="panel chart-panel">
      <div className="panel-heading"><div><h2>Document activity</h2><p>Uploads over the last {months} months</p></div>
        <Select className="select-button" aria-label="Chart date range" value={String(months)} onValueChange={(value) => onMonthsChange(Number(value))} options={[{ value: '3', label: 'Last 3 months' }, { value: '6', label: 'Last 6 months' }, { value: '12', label: 'Last 12 months' }]} />
      </div>
      {loading ? <LoadingState className="loading-state-chart-content" label="Loading chart" /> : <div className="chart-area">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={activity} margin={{ top: 12, right: 4, left: -20, bottom: 0 }}>
            <defs><linearGradient id="uploadGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6964d8" stopOpacity={.22} /><stop offset="95%" stopColor="#6964d8" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="#ececf2" vertical={false} /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#9395a5', fontSize: 11 }} dy={10} />
            <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#9395a5', fontSize: 11 }} />
            <Tooltip contentStyle={{ border: '1px solid #e7e7ee', borderRadius: 10, boxShadow: '0 8px 22px #24244414' }} />
            <Area type="monotone" dataKey="count" name="Uploads" stroke="#6964d8" strokeWidth={2.5} fill="url(#uploadGradient)" activeDot={{ r: 5, strokeWidth: 2, fill: '#fff' }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>}
    </section>
    <section className="panel breakdown-panel">
      <div className="panel-heading"><div><h2>By category</h2><p>Document distribution</p></div><Link className="text-link" to="/documents">Browse</Link></div>
      {loading ? <LoadingState className="loading-state-chart-content" label="Loading chart" /> : data?.categoryCounts.length ? <>
        <div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart>
          <Pie data={data.categoryCounts} dataKey="count" nameKey="name" innerRadius={57} outerRadius={77} paddingAngle={data.categoryCounts.length > 1 ? 4 : 0} stroke="none" isAnimationActive={false}>
            {data.categoryCounts.map((item, index) => <Cell key={item.name} fill={categoryColors[index % categoryColors.length]} />)}
          </Pie><Tooltip />
        </PieChart></ResponsiveContainer><div className="donut-label"><strong>{data.totalDocuments}</strong><span>files</span></div></div>
        <div className="legend-list">{data.categoryCounts.slice(0, 4).map((category, index) => <Link to={`/documents?category=${encodeURIComponent(category.name)}`} key={category.name}><i style={{ backgroundColor: categoryColors[index % categoryColors.length] }} /><span>{category.name}</span><b>{category.count}</b></Link>)}</div>
      </> : <p className="empty-inline">Categories appear as files are added.</p>}
    </section>
  </div>
}
