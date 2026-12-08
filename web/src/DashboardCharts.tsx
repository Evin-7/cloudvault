import { useMemo, useState } from 'react'
import { tx, formatNumber } from './i18n'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Dashboard } from './api'
import { LoadingState } from './ui/LoadingState'
import { Select } from './ui/Select'

const categoryColors = ['#6964d8', '#a39ff2', '#68b6a1', '#efb454', '#db8396']
const emptyRingColor = 'var(--line-strong)'
const tooltipStyle = {
  border: '1px solid var(--line)',
  borderRadius: 10,
  backgroundColor: 'var(--surface-elevated)',
  color: 'var(--ink)',
  boxShadow: 'var(--shadow-overlay)',
}

export default function DashboardCharts({ data, loading, months, onMonthsChange }: {
  data?: Dashboard
  loading: boolean
  months: number
  onMonthsChange: (months: number) => void
}) {
  const [today] = useState(() => new Date())
  const { i18n } = useTranslation()
  const locale = i18n.resolvedLanguage || 'en'
  const activity = useMemo(() => {
    const firstMonth = new Date(today.getFullYear(), today.getMonth() - months + 1, 1)
    const uploadsByMonth = new Map(data?.monthlyUploads.flatMap((item) => item.yearMonth ? [[item.yearMonth, item.count] as const] : []) ?? [])
    const legacyUploadsByMonth = new Map(data?.monthlyUploads.flatMap((item) => item.month ? [[item.month, item.count] as const] : []) ?? [])
    return Array.from({ length: months }, (_, index) => {
      const date = new Date(firstMonth.getFullYear(), firstMonth.getMonth() + index, 1)
      const yearMonth = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
      const label = new Intl.DateTimeFormat(locale, { month: 'short', ...(months === 12 ? { year: '2-digit' } : {}) }).format(date)
      const legacyLabel = new Intl.DateTimeFormat('en', { month: 'short' }).format(date)
      return { month: label, count: uploadsByMonth.get(yearMonth) ?? legacyUploadsByMonth.get(legacyLabel) ?? 0 }
    })
  }, [data, locale, months, today])
  const categoryCounts = data?.categoryCounts ?? []
  const positiveCategories = categoryCounts.flatMap((category, index) => category.count > 0
    ? [{ ...category, color: categoryColors[index % categoryColors.length] }]
    : [])
  const hasCategoryData = (data?.totalDocuments ?? 0) > 0 && positiveCategories.length > 0
  const pieData = hasCategoryData ? positiveCategories : [{ name: 'No documents', count: 1, color: emptyRingColor }]
  const totalDocuments = Math.max(0, data?.totalDocuments ?? 0)

  return <div className="dashboard-grid">
    <section className="panel chart-panel">
      <div className="panel-heading chart-panel-heading"><div><h2>{tx("Document activity")}</h2><p>{tx("Uploads over the last")}{" "}{months}{" "}{tx("months")}</p></div>
        <Select className="select-button chart-range-select" aria-label={tx("Chart date range")} value={String(months)} onValueChange={(value) => onMonthsChange(Number(value))} options={[{ value: '3', label: tx("Last 3 months") }, { value: '6', label: tx("Last 6 months") }, { value: '12', label: tx("Last 12 months") }]} />
      </div>
      {loading ? <LoadingState className="loading-state-chart-content" label={tx("Loading chart")} /> : <div className="chart-area">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={activity} margin={{ top: 12, right: 12, left: 0, bottom: 8 }}>
            <defs><linearGradient id="uploadGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={.22} /><stop offset="95%" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} dy={8} />
            <YAxis width={48} allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
            <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'var(--ink)' }} itemStyle={{ color: 'var(--muted-strong)' }} />
            <Area type="monotone" dataKey="count" name="Uploads" stroke="var(--primary)" strokeWidth={2.5} fill="url(#uploadGradient)" activeDot={{ r: 5, strokeWidth: 2, fill: 'var(--surface)' }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>}
    </section>
    <section className="panel breakdown-panel">
      <div className="panel-heading"><div><h2>{tx("By category")}</h2><p>{tx("Document distribution")}</p></div><Link className="text-link" to="/documents">{tx("Browse")}</Link></div>
      {loading ? <LoadingState className="loading-state-chart-content" label={tx("Loading chart")} /> : <>
        <div className="donut-wrap">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
              <Pie data={pieData} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius="62%" outerRadius="75%" paddingAngle={hasCategoryData && positiveCategories.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
                {pieData.map((item, index) => <Cell key={`${item.name}-${index}`} fill={item.color} />)}
              </Pie>
              {hasCategoryData && <Tooltip contentStyle={tooltipStyle} labelStyle={{ color: 'var(--ink)' }} itemStyle={{ color: 'var(--muted-strong)' }} />}
            </PieChart>
          </ResponsiveContainer>
          <div className="donut-label"><strong>{formatNumber(totalDocuments)}</strong><span>{tx(totalDocuments === 1 ? 'file' : 'files')}</span></div>
        </div>
        {hasCategoryData ? <div className="legend-list">{categoryCounts.map((category, index) => <Link to={`/documents?category=${encodeURIComponent(category.name)}`} key={category.name} title={category.name}><i style={{ backgroundColor: categoryColors[index % categoryColors.length] }} /><span>{category.name}</span><b>{formatNumber(category.count)}</b></Link>)}</div> : <p className="empty-inline donut-empty">{tx("No documents yet")}</p>}
      </>}
    </section>
  </div>
}
