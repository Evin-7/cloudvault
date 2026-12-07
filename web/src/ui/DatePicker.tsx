import { useState, type HTMLAttributes } from 'react'
import { currentLanguage, formatDate, tx } from '../i18n'
import { useTranslation } from 'react-i18next'
import * as Popover from '@radix-ui/react-popover'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, LoaderCircle, X } from 'lucide-react'
import { DayPicker } from '@daypicker/react'
import './DatePicker.css'

const MIN_YEAR = 1900
const MAX_YEAR = 2100

function parseDate(value?: string): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day, 12)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined
  return date
}

function toDateValue(date?: Date): string {
  if (!date) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatDisplayDate(date?: Date): string {
  if (!date) return ''
  return formatDate(date, { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function firstOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 12)
}

function compareMonths(left: Date, right: Date): number {
  return left.getFullYear() * 12 + left.getMonth() - (right.getFullYear() * 12 + right.getMonth())
}

function clampDate(date: Date, minDate?: Date, maxDate?: Date): Date {
  if (minDate && date < minDate) return minDate
  if (maxDate && date > maxDate) return maxDate
  return date
}

export type CalendarProps = {
  selected?: Date
  onSelect: (date?: Date) => void
  minDate?: Date
  maxDate?: Date
  className?: string
}

/** A theme-aware calendar grid with explicit month/year navigation. */
export function Calendar({ selected, onSelect, minDate, maxDate, className }: CalendarProps) {
  useTranslation()
  const months = Array.from({ length: 12 }, (_, index) => new Intl.DateTimeFormat(currentLanguage(), { month: 'short' }).format(new Date(2024, index, 1)))
  const [month, setMonth] = useState(() => firstOfMonth(clampDate(selected ?? new Date(), minDate, maxDate)))
  const [monthYearOpen, setMonthYearOpen] = useState(false)

  const firstMonth = minDate ? firstOfMonth(minDate) : undefined
  const lastMonth = maxDate ? firstOfMonth(maxDate) : undefined
  const [today] = useState(() => {
    const date = new Date()
    date.setHours(12, 0, 0, 0)
    return date
  })
  const canGoPrevious = !firstMonth || compareMonths(month, firstMonth) > 0
  const canGoNext = !lastMonth || compareMonths(month, lastMonth) < 0
  const disabled = minDate && maxDate
    ? [{ before: minDate }, { after: maxDate }]
    : minDate
      ? { before: minDate }
      : maxDate
        ? { after: maxDate }
        : undefined

  function setCalendarMonth(year: number, monthIndex: number) {
    const nextMonth = firstOfMonth(new Date(year, monthIndex, 1, 12))
    if (firstMonth && compareMonths(nextMonth, firstMonth) < 0) return
    if (lastMonth && compareMonths(nextMonth, lastMonth) > 0) return
    setMonth(nextMonth)
  }

  function canShowMonth(monthIndex: number) {
    const candidate = firstOfMonth(new Date(month.getFullYear(), monthIndex, 1, 12))
    return (!firstMonth || compareMonths(candidate, firstMonth) >= 0)
      && (!lastMonth || compareMonths(candidate, lastMonth) <= 0)
  }

  const yearMin = firstMonth?.getFullYear() ?? MIN_YEAR
  const yearMax = lastMonth?.getFullYear() ?? MAX_YEAR

  return <section className={`cv-calendar${className ? ` ${className}` : ''}`} aria-label={tx("Calendar")}>
    <header className="cv-calendar__header">
      <button className="cv-calendar__nav-button" type="button" aria-label={tx("Previous month")} disabled={!canGoPrevious} onClick={() => setCalendarMonth(month.getFullYear(), month.getMonth() - 1)}>
        <ChevronLeft size={17} aria-hidden="true" />
      </button>
      <button className="cv-calendar__month-trigger" type="button" aria-expanded={monthYearOpen} aria-label={`${tx('Choose month and year')}, ${formatDate(month, { month: 'long', year: 'numeric' })}`} onClick={() => setMonthYearOpen((open) => !open)}>
        {formatDate(month, { month: 'long', year: 'numeric' })}
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      <button className="cv-calendar__nav-button" type="button" aria-label={tx("Next month")} disabled={!canGoNext} onClick={() => setCalendarMonth(month.getFullYear(), month.getMonth() + 1)}>
        <ChevronRight size={17} aria-hidden="true" />
      </button>
    </header>

    {monthYearOpen && <section className="cv-calendar__month-picker" aria-label={tx("Choose month and year")}>
      <div className="cv-calendar__year-control">
        <button type="button" aria-label={tx("Previous year")} disabled={month.getFullYear() <= yearMin} onClick={() => setCalendarMonth(month.getFullYear() - 1, month.getMonth())}><ChevronLeft size={15} aria-hidden="true" /></button>
        <label className="cv-calendar__year-label">{tx("Year")}<input key={month.getFullYear()} type="number" inputMode="numeric" min={yearMin} max={yearMax} defaultValue={month.getFullYear()} aria-label={tx("Calendar year")} onChange={(event) => {
            const nextYear = Number(event.currentTarget.value)
            if (Number.isInteger(nextYear) && nextYear >= yearMin && nextYear <= yearMax) setCalendarMonth(nextYear, month.getMonth())
          }} onBlur={(event) => { event.currentTarget.value = String(month.getFullYear()) }} />
        </label>
        <button type="button" aria-label={tx("Next year")} disabled={month.getFullYear() >= yearMax} onClick={() => setCalendarMonth(month.getFullYear() + 1, month.getMonth())}><ChevronRight size={15} aria-hidden="true" /></button>
      </div>
      <div className="cv-calendar__month-grid" role="group" aria-label={tx("Months")}>
        {months.map((name, index) => <button key={index} type="button" className="cv-calendar__month-option" aria-pressed={month.getMonth() === index} disabled={!canShowMonth(index)} onClick={() => { setCalendarMonth(month.getFullYear(), index); setMonthYearOpen(false) }}>{name}</button>)}
      </div>
    </section>}

    <DayPicker
      mode="single"
      month={month}
      onMonthChange={(nextMonth) => setMonth(firstOfMonth(nextMonth))}
      selected={selected}
      onSelect={onSelect}
      disabled={disabled}
      startMonth={firstMonth}
      endMonth={lastMonth}
      showOutsideDays
      autoFocus
      className="cv-calendar__day-picker"
      classNames={{
        root: 'cv-calendar__day-picker-root',
        months: 'cv-calendar__months',
        month: 'cv-calendar__month',
        month_caption: 'cv-calendar__hidden-caption',
        nav: 'cv-calendar__hidden-nav',
        month_grid: 'cv-calendar__grid',
        weekdays: 'cv-calendar__weekdays',
        weekday: 'cv-calendar__weekday',
        weeks: 'cv-calendar__weeks',
        week: 'cv-calendar__week',
        day: 'cv-calendar__day',
        day_button: 'cv-calendar__day-button',
        selected: 'cv-calendar__selected',
        today: 'cv-calendar__today',
        outside: 'cv-calendar__outside',
        disabled: 'cv-calendar__disabled',
        hidden: 'cv-calendar__hidden',
      }}
    />

    <footer className="cv-calendar__footer">
      <button type="button" className="cv-calendar__footer-button" disabled={!selected} onClick={() => onSelect(undefined)}>{tx("Clear")}</button>
      <button type="button" className="cv-calendar__footer-button" disabled={Boolean((minDate && today < minDate) || (maxDate && today > maxDate))} onClick={() => onSelect(today)}>{tx("Today")}</button>
    </footer>
  </section>
}

export type DatePickerProps = {
  value: string
  onChange: (value: string) => void
  id?: string
  ariaLabel?: string
  placeholder?: string
  minDate?: string
  maxDate?: string
  disabled?: boolean
  loading?: boolean
  clearable?: boolean
  className?: string
}

/** A custom date control that keeps API values as local YYYY-MM-DD dates. */
export function DatePicker({ value, onChange, id, ariaLabel, placeholder = 'DD/MM/YYYY', minDate, maxDate, disabled = false, loading = false, clearable = true, className }: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const selectedDate = parseDate(value)
  const minimum = parseDate(minDate)
  const maximum = parseDate(maxDate)
  const isDisabled = disabled || loading

  function openCalendar(nextOpen: boolean) {
    if (nextOpen) setOpen(true)
    else setOpen(false)
  }

  return <Popover.Root open={open} onOpenChange={openCalendar}>
    <div className={`cv-date-picker${isDisabled ? ' is-disabled' : ''}${className ? ` ${className}` : ''}`}>
      <Popover.Trigger asChild>
        <button id={id} className="cv-date-picker__trigger" type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} aria-busy={loading || undefined} disabled={isDisabled}>
          {loading ? <LoaderCircle className="cv-date-picker__icon spin" size={16} aria-hidden="true" /> : <CalendarDays className="cv-date-picker__icon" size={16} aria-hidden="true" />}
          <span className={selectedDate ? 'cv-date-picker__value' : 'cv-date-picker__placeholder'}>{selectedDate ? formatDisplayDate(selectedDate) : placeholder}</span>
          <ChevronDown className="cv-date-picker__chevron" size={15} aria-hidden="true" />
        </button>
      </Popover.Trigger>
      {clearable && selectedDate && <button className="cv-date-picker__clear" type="button" aria-label={tx("Clear date")} disabled={isDisabled} onClick={() => onChange('')}><X size={14} aria-hidden="true" /></button>}
    </div>
    <Popover.Portal>
      <Popover.Content className="cv-date-picker__popover" aria-label={ariaLabel ? `Choose ${ariaLabel.toLowerCase()}` : 'Choose date'} side="bottom" align="start" sideOffset={6} collisionPadding={12} avoidCollisions>
        <Calendar selected={selectedDate} minDate={minimum} maxDate={maximum} onSelect={(date) => { onChange(toDateValue(date)); setOpen(false) }} />
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
}

export type DateRangePickerProps = {
  fromValue: string
  toValue: string
  onFromChange: (value: string) => void
  onToChange: (value: string) => void
  disabled?: boolean
  className?: string
  fromLabel?: string
  toLabel?: string
} & Omit<HTMLAttributes<HTMLDivElement>, 'onChange'>

/** Two coordinated date controls; each boundary remains independently clearable. */
export function DateRangePicker({ fromValue, toValue, onFromChange, onToChange, disabled = false, className, fromLabel = 'From', toLabel = 'To', ...props }: DateRangePickerProps) {
  return <div {...props} className={`cv-date-range-picker${className ? ` ${className}` : ''}`} role="group" aria-label={tx("Date range")}>
    <label className="cv-date-range-picker__field">{fromLabel}<DatePicker value={fromValue} onChange={onFromChange} ariaLabel={fromLabel} maxDate={toValue || undefined} disabled={disabled} /></label>
    <span className="cv-date-range-picker__separator" aria-hidden="true">{tx("to")}</span>
    <label className="cv-date-range-picker__field">{toLabel}<DatePicker value={toValue} onChange={onToChange} ariaLabel={toLabel} minDate={fromValue || undefined} disabled={disabled} /></label>
  </div>
}

