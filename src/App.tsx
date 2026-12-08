import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import {
  LayoutDashboard, Target, ClipboardCheck, BarChart3, Settings as Cog, Bell, Plus, Trash2, Pencil, Check,
  X, Flame, Download, Upload, PanelLeftClose, PanelLeft, Sun, Moon, Clock, AlertTriangle,
} from 'lucide-react'
import { localRepo, parse, emptyData } from './repo'
import type { AppData, Goal, Priority } from './types'

/* ---------- helpers ---------- */
type View = 'overview' | 'goals' | 'review' | 'analytics' | 'settings'
type Fields = Omit<Goal, 'id' | 'completed' | 'completedAt' | 'createdAt'>
type Day = { t: number; d: number }
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const hm = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
const addDays = (s: string, n: number) => { const d = new Date(s + 'T00:00'); d.setDate(d.getDate() + n); return ymd(d) }
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)
const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36)
const key = (g: Goal) => `${g.id}|${g.date}|${g.reminder}`
const fmt = (s: string, o: Intl.DateTimeFormatOptions) => new Date(s + 'T00:00').toLocaleDateString(undefined, o)
const byDay = (gs: Goal[]) => {
  const m: Record<string, Day> = {}
  gs.forEach((g) => { const x = (m[g.date] ??= { t: 0, d: 0 }); x.t++; if (g.completed) x.d++ })
  return m
}
const streak = (m: Record<string, Day>, today: string) => {
  let d = today, n = 0
  if (!m[d]?.d) d = addDays(d, -1)
  while (m[d]?.d) { n++; d = addDays(d, -1) }
  return n
}
const bestStreak = (m: Record<string, Day>) => {
  let b = 0, run = 0, prev = ''
  Object.keys(m).filter((k) => m[k].d).sort().forEach((k) => { run = prev && addDays(prev, 1) === k ? run + 1 : 1; b = Math.max(b, run); prev = k })
  return b
}

const NAV: [View, string, typeof Target][] = [
  ['overview', 'Overview', LayoutDashboard], ['goals', 'My Goals', Target], ['review', 'Daily Review', ClipboardCheck],
  ['analytics', 'Analytics', BarChart3], ['settings', 'Settings', Cog],
]
const PRI: Record<Priority, string> = { high: 'bg-rose-500/15 text-rose-400', medium: 'bg-amber-500/15 text-amber-400', low: 'bg-emerald-500/15 text-emerald-400' }
const card = 'rounded-2xl border border-line bg-card p-5 backdrop-blur-md'
const btn = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition active:scale-95'
const prim = `${btn} bg-gradient-to-r from-vio to-blu text-white shadow-lg shadow-vio/25 hover:brightness-110`
const ghost = `${btn} border border-line hover:bg-fg/5`
const inp = 'w-full rounded-xl border border-line bg-card px-3 py-2 text-sm outline-none focus:border-vio focus:ring-2 focus:ring-vio/30'
const grad = 'bg-gradient-to-r from-vio to-blu bg-clip-text text-transparent'

/* ---------- small components ---------- */
function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`${card} ${className}`}>{children}</motion.section>
}
const Stat = ({ label, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) => (
  <Card><div className="flex items-center justify-between text-mut"><span className="text-xs uppercase tracking-wider">{label}</span>{icon}</div><p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p></Card>
)
function Ring({ p }: { p: number }) {
  const r = 54, c = 2 * Math.PI * r
  return (
    <div className="relative grid size-36 shrink-0 place-items-center">
      <svg viewBox="0 0 128 128" className="absolute inset-0 -rotate-90">
        <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor="#38bdf8" /></linearGradient></defs>
        <circle cx="64" cy="64" r={r} fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="10" />
        <motion.circle cx="64" cy="64" r={r} fill="none" stroke="url(#rg)" strokeWidth="10" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - p / 100) }} transition={{ duration: 0.9, ease: 'easeOut' }} />
      </svg>
      <span className="text-3xl font-semibold tabular-nums">{p}%</span>
    </div>
  )
}
function Modal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div onClick={(e) => e.stopPropagation()} initial={{ scale: 0.95, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}
        className="max-h-[90vh] w-full max-w-md overflow-auto rounded-2xl border border-line bg-bg p-6 shadow-2xl">{children}</motion.div>
    </motion.div>
  )
}
function GoalRow({ g, today, onToggle, onEdit, onDel, onMove }: { g: Goal; today: string; onToggle: () => void; onEdit: () => void; onDel: () => void; onMove?: () => void }) {
  const over = !g.completed && g.date < today
  return (
    <motion.li layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -20 }} className="flex items-start gap-3 rounded-xl border border-line bg-card p-3">
      <button aria-label={g.completed ? 'Reopen goal' : 'Complete goal'} onClick={onToggle}
        className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border transition ${g.completed ? 'border-transparent bg-gradient-to-br from-vio to-blu text-white' : 'border-mut hover:border-vio'}`}>
        {g.completed && <Check size={14} />}
      </button>
      <div className="min-w-0 flex-1">
        <p className={`font-medium ${g.completed ? 'text-mut line-through' : ''}`}>{g.title}</p>
        {g.description && <p className="text-sm text-mut">{g.description}</p>}
        <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
          <span className={`rounded-full px-2 py-0.5 capitalize ${PRI[g.priority]}`}>{g.priority}</span>
          <span className="rounded-full bg-fg/5 px-2 py-0.5 text-mut">{g.category}</span>
          <span className="rounded-full bg-fg/5 px-2 py-0.5 text-mut">{g.date === today ? 'Today' : fmt(g.date, { month: 'short', day: 'numeric' })}</span>
          {g.reminder && <span className="inline-flex items-center gap-1 rounded-full bg-blu/15 px-2 py-0.5 text-blu"><Clock size={11} />{g.reminder}</span>}
          {over && <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-rose-400"><AlertTriangle size={11} />Overdue</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1 text-mut">
        {over && onMove && <button onClick={onMove} className="rounded-lg px-2 py-1 text-xs text-vio hover:bg-vio/10">Move to today</button>}
        <button aria-label="Edit goal" onClick={onEdit} className="rounded-lg p-1.5 hover:bg-fg/10"><Pencil size={16} /></button>
        <button aria-label="Delete goal" onClick={onDel} className="rounded-lg p-1.5 hover:bg-rose-500/15 hover:text-rose-400"><Trash2 size={16} /></button>
      </div>
    </motion.li>
  )
}
const L = ({ t, children }: { t: string; children: ReactNode }) => <label className="block text-xs font-medium text-mut">{t}<div className="mt-1">{children}</div></label>

function GoalForm({ goal, today, onSave, onClose }: { goal?: Goal; today: string; onSave: (f: Fields) => void; onClose: () => void }) {
  const [f, setF] = useState<Record<string, string>>({
    title: goal?.title ?? '', description: goal?.description ?? '', category: goal?.category ?? 'General',
    priority: goal?.priority ?? 'medium', date: goal?.date ?? today, reminder: goal?.reminder ?? '',
  })
  const [err, setErr] = useState('')
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const title = f.title.trim()
    if (!title) return setErr('Please give your goal a title.')
    if (title.length > 80) return setErr('Title must be 80 characters or fewer.')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return setErr('Please choose a valid deadline.')
    onSave({ title, description: f.description.trim(), category: f.category.trim() || 'General', priority: f.priority as Priority, date: f.date, reminder: f.reminder })
  }
  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{goal ? 'Edit goal' : 'New goal'}</h2><button type="button" aria-label="Close" onClick={onClose} className="rounded-lg p-1 text-mut hover:bg-fg/10"><X size={18} /></button></div>
      <L t="Title"><input autoFocus className={inp} value={f.title} onChange={set('title')} placeholder="e.g. Finish project proposal" /></L>
      <L t="Description"><textarea className={inp} rows={2} value={f.description} onChange={set('description')} placeholder="Optional details" /></L>
      <div className="grid grid-cols-2 gap-3">
        <L t="Priority"><select className={inp} value={f.priority} onChange={set('priority')}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></L>
        <L t="Category"><input className={inp} list="cats" value={f.category} onChange={set('category')} /><datalist id="cats">{['General', 'Work', 'Health', 'Learning', 'Personal'].map((c) => <option key={c} value={c} />)}</datalist></L>
        <L t="Deadline"><input type="date" className={inp} value={f.date} onChange={set('date')} /></L>
        <L t="Reminder time"><input type="time" className={inp} value={f.reminder} onChange={set('reminder')} /></L>
      </div>
      {err && <p role="alert" className="text-sm text-rose-400">{err}</p>}
      <div className="flex justify-end gap-2 pt-2"><button type="button" onClick={onClose} className={ghost}>Cancel</button><button className={prim}>{goal ? 'Save changes' : 'Add goal'}</button></div>
    </form>
  )
}
function Bars({ data, step }: { data: { l: string; t: number; d: number }[]; step: number }) {
  const max = Math.max(1, ...data.map((x) => x.t))
  return (
    <div className="flex h-44 items-end gap-1">
      {data.map((x, i) => (
        <div key={i} title={`${x.l}: ${x.d}/${x.t} completed`} className="flex h-full flex-1 flex-col justify-end gap-1">
          <div className="flex flex-1 items-end"><motion.div initial={{ height: 0 }} animate={{ height: `${(x.t / max) * 100}%` }} className="relative w-full overflow-hidden rounded-t bg-fg/10">
            <div className="absolute bottom-0 w-full bg-gradient-to-t from-vio to-blu" style={{ height: `${pct(x.d, x.t)}%` }} /></motion.div></div>
          <span className="h-4 text-center text-[10px] text-mut">{i % step === 0 ? x.l : ''}</span>
        </div>
      ))}
    </div>
  )
}
const Empty = ({ text }: { text: string }) => <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-mut">{text}</p>

/* ---------- views ---------- */
function Review({ data, setData, today }: { data: AppData; setData: (f: (d: AppData) => AppData) => void; today: string }) {
  const [date, setDate] = useState(today)
  const gs = data.goals.filter((g) => g.date === date)
  const done = gs.filter((g) => g.completed), open = gs.filter((g) => !g.completed)
  const hist = Object.entries(byDay(data.goals)).filter(([d]) => d < today).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 30)
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div><p className="text-xs uppercase tracking-wider text-mut">Reviewing</p><input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${inp} mt-1 w-auto`} /></div>
          <div className="text-right"><p className={`text-4xl font-semibold ${grad}`}>{pct(done.length, gs.length)}%</p><p className="text-sm text-mut">{done.length} of {gs.length} completed</p></div>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Completed ({done.length})</h2>
          {done.length ? <ul className="space-y-2">{done.map((g) => <li key={g.id} className="flex items-center gap-2 text-sm"><Check size={16} className="text-emerald-400" />{g.title}</li>)}</ul> : <Empty text="No completed goals on this day." />}
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Incomplete ({open.length})</h2>
          {open.length ? <ul className="space-y-3">{open.map((g) => (
            <li key={g.id}><p className="mb-1 text-sm font-medium">{g.title}</p>
              <input className={inp} maxLength={300} placeholder="Why wasn't this completed?" value={data.reasons[g.id] ?? ''}
                onChange={(e) => setData((d) => ({ ...d, reasons: { ...d.reasons, [g.id]: e.target.value } }))} /></li>))}</ul> : <Empty text={gs.length ? 'Everything was completed. Great day!' : 'No goals on this day.'} />}
        </Card>
      </div>
      <Card>
        <h2 className="mb-3 font-semibold">Previous days</h2>
        {hist.length ? <ul className="space-y-1">{hist.map(([d, v]) => (
          <li key={d}><button onClick={() => setDate(d)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-fg/5 ${d === date ? 'bg-vio/10' : ''}`}>
            <span>{fmt(d, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span className="text-mut">{v.d}/{v.t} · {pct(v.d, v.t)}%</span></button></li>))}</ul> : <Empty text="Records for past days will appear here." />}
      </Card>
    </div>
  )
}

function Analytics({ goals, today }: { goals: Goal[]; today: string }) {
  const m = byDay(goals)
  const series = (n: number, o: Intl.DateTimeFormatOptions) => Array.from({ length: n }, (_, i) => { const d = addDays(today, i - n + 1); return { l: fmt(d, o), t: m[d]?.t ?? 0, d: m[d]?.d ?? 0 } })
  const total = goals.length, done = goals.filter((g) => g.completed).length
  const high = goals.filter((g) => g.priority === 'high')
  const start = addDays(today, -118), blanks = new Date(start + 'T00:00').getDay()
  const cells = [...Array(blanks).fill(null), ...Array.from({ length: 119 }, (_, i) => addDays(start, i))] as (string | null)[]
  if (!total) return <Empty text="Analytics are built from your saved goals. Add and complete a few goals to see charts here." />
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total goals" value={total} icon={<Target size={18} />} />
        <Stat label="Completion rate" value={`${pct(done, total)}%`} icon={<Check size={18} />} />
        <Stat label="Current streak" value={`${streak(m, today)}d`} icon={<Flame size={18} />} />
        <Stat label="Best streak" value={`${bestStreak(m)}d`} icon={<Flame size={18} />} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card><h2 className="mb-4 font-semibold">This week</h2><Bars data={series(7, { weekday: 'short' })} step={1} /></Card>
        <Card><h2 className="mb-4 font-semibold">Last 30 days</h2><Bars data={series(30, { day: 'numeric' })} step={5} /></Card>
      </div>
      <Card>
        <h2 className="mb-1 font-semibold">Activity heatmap</h2>
        <p className="mb-3 text-sm text-mut">Completed goals per day over the last 17 weeks. High-priority completion: {pct(high.filter((g) => g.completed).length, high.length)}%.</p>
        <div className="overflow-x-auto"><div className="grid w-max grid-flow-col grid-rows-7 gap-1">
          {cells.map((d, i) => d ? <div key={i} title={`${d}: ${m[d]?.d ?? 0} completed`} className="size-4 rounded-[4px]" style={{ background: m[d]?.d ? `rgba(139,92,246,${0.3 + Math.min(m[d].d, 4) * 0.175})` : 'var(--line)' }} /> : <div key={i} className="size-4" />)}
        </div></div>
      </Card>
    </div>
  )
}

const Toggle = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
  <button role="switch" aria-checked={on} aria-label={label} onClick={onClick} className={`relative h-6 w-11 rounded-full transition ${on ? 'bg-gradient-to-r from-vio to-blu' : 'bg-fg/20'}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} /></button>
)

function SettingsView({ data, setData, toast, onClear }: { data: AppData; setData: (f: (d: AppData) => AppData) => void; toast: (t: string) => void; onClear: () => void }) {
  const s = data.settings
  const upd = (p: Partial<AppData['settings']>) => setData((d) => ({ ...d, settings: { ...d.settings, ...p } }))
  const supported = 'Notification' in window
  const [perm, setPerm] = useState<string>(supported ? Notification.permission : 'unsupported')
  const file = useRef<HTMLInputElement>(null)
  const exportJson = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = `goal-tracker-${ymd()}.json`; a.click(); URL.revokeObjectURL(a.href)
  }
  const importJson = async (f?: File) => {
    if (!f) return
    try { const parsed = parse(await f.text()); setData(() => parsed); toast('Data imported successfully') } catch (e) { toast(`Import failed: ${(e as Error).message}`) }
    if (file.current) file.current.value = ''
  }
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Card><h2 className="mb-3 font-semibold">Profile</h2><label className="text-xs text-mut">Display name</label>
        <input className={`${inp} mt-1`} maxLength={40} value={s.name} onChange={(e) => upd({ name: e.target.value })} placeholder="Your name" /></Card>
      <Card className="space-y-4">
        <div className="flex items-center justify-between"><div><h2 className="font-semibold">Theme</h2><p className="text-sm text-mut">{s.theme === 'dark' ? 'Dark' : 'Light'} mode</p></div>
          <button className={ghost} onClick={() => upd({ theme: s.theme === 'dark' ? 'light' : 'dark' })}>{s.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}Switch</button></div>
        <div className="flex items-center justify-between"><div><h2 className="font-semibold">Browser notifications</h2><p className="text-sm text-mut">Permission: {perm}</p></div><Toggle on={s.notify} label="Browser notifications" onClick={() => upd({ notify: !s.notify })} /></div>
        {supported && perm !== 'granted' && <button className={ghost} onClick={async () => setPerm(await Notification.requestPermission())}><Bell size={16} />Allow browser notifications</button>}
        <p className="text-xs text-mut">Reminders only fire while this app is open in a browser tab. They are not delivered when the browser is fully closed. In-app alerts always appear.</p>
      </Card>
      <Card><h2 className="mb-3 font-semibold">Your data</h2>
        <div className="flex flex-wrap gap-2"><button className={ghost} onClick={exportJson}><Download size={16} />Export JSON</button>
          <button className={ghost} onClick={() => file.current?.click()}><Upload size={16} />Import JSON</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => importJson(e.target.files?.[0])} />
          <button className={`${btn} border border-rose-500/40 text-rose-400 hover:bg-rose-500/10`} onClick={onClear}><Trash2 size={16} />Clear all data</button></div>
        <p className="mt-2 text-xs text-mut">Data is stored only in this browser. Importing replaces your current data.</p></Card>
    </div>
  )
}

/* ---------- app ---------- */
export default function App() {
  const [data, setData] = useState<AppData>(() => localRepo.load())
  const [view, setView] = useState<View>('overview')
  const [collapsed, setCollapsed] = useState(false)
  const [form, setForm] = useState<Goal | 'new' | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const [filter, setFilter] = useState('All')
  const [toasts, setToasts] = useState<{ id: string; text: string }[]>([])
  const [now, setNow] = useState(new Date())
  const ref = useRef(data); ref.current = data
  const sent = useRef(new Set<string>())
  const { goals, settings } = data
  const today = ymd(now)

  const toast = (text: string) => {
    const id = uid()
    setToasts((t) => [...t, { id, text }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 8000)
  }
  useEffect(() => { localRepo.save(data) }, [data])
  useEffect(() => { document.documentElement.classList.toggle('dark', settings.theme === 'dark') }, [settings.theme])
  useEffect(() => {
    const tick = () => {
      const n = new Date(), t = ymd(n), h = hm(n), d = ref.current
      setNow(n)
      const due = d.goals.filter((g) => !g.completed && g.reminder && g.date === t && g.reminder <= h && !d.notified.includes(key(g)) && !sent.current.has(key(g)))
      if (!due.length) return
      due.forEach((g) => {
        sent.current.add(key(g))
        toast(`Reminder: ${g.title}`)
        if (d.settings.notify && 'Notification' in window && Notification.permission === 'granted') new Notification(`Reminder: ${g.title}`, { body: g.description || `Scheduled for ${g.reminder}` })
      })
      setData((p) => ({ ...p, notified: [...p.notified, ...due.map(key)].slice(-300) }))
    }
    tick()
    const i = setInterval(tick, 15000)
    return () => clearInterval(i)
  }, [])

  const patch = (fn: (g: Goal[]) => Goal[]) => setData((d) => ({ ...d, goals: fn(d.goals) }))
  const toggle = (id: string) => patch((gs) => gs.map((g) => (g.id === id ? { ...g, completed: !g.completed, completedAt: g.completed ? undefined : new Date().toISOString() } : g)))
  const remove = (id: string) => { patch((gs) => gs.filter((g) => g.id !== id)); toast('Goal deleted') }
  const move = (id: string) => patch((gs) => gs.map((g) => (g.id === id ? { ...g, date: today } : g)))
  const save = (v: Fields) => {
    if (form && form !== 'new') { const id = form.id; patch((gs) => gs.map((g) => (g.id === id ? { ...g, ...v } : g))) }
    else patch((gs) => [{ ...v, id: uid(), completed: false, createdAt: new Date().toISOString() }, ...gs])
    setForm(null)
  }
  const rowProps = (g: Goal) => ({ g, today, onToggle: () => toggle(g.id), onEdit: () => setForm(g), onDel: () => remove(g.id), onMove: () => move(g.id) })

  const todays = goals.filter((g) => g.date === today)
  const done = todays.filter((g) => g.completed).length
  const p = pct(done, todays.length)
  const days = useMemo(() => byDay(goals), [goals])
  const overdue = goals.filter((g) => !g.completed && g.date < today)
  const upcoming = todays.filter((g) => !g.completed && g.reminder && g.reminder >= hm(now)).sort((a, b) => a.reminder.localeCompare(b.reminder))
  const hour = now.getHours()
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const shown = goals.filter((g) => filter === 'All' || (filter === 'Pending' && !g.completed) || (filter === 'Completed' && g.completed) || (filter === 'High priority' && g.priority === 'high'))
    .sort((a, b) => Number(a.completed) - Number(b.completed) || a.date.localeCompare(b.date) || (a.reminder || '99').localeCompare(b.reminder || '99'))
  const addBtn = <button className={prim} onClick={() => setForm('new')}><Plus size={16} />Add goal</button>
  const goalList = (list: Goal[], empty: string) => list.length
    ? <ul className="space-y-2"><AnimatePresence initial={false}>{list.map((g) => <GoalRow key={g.id} {...rowProps(g)} />)}</AnimatePresence></ul> : <Empty text={empty} />

  return (
    <div className="flex min-h-screen">
      <motion.aside animate={{ width: collapsed ? 76 : 248 }} className="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-card p-3 backdrop-blur-xl md:flex">
        <div className="mb-6 flex items-center gap-3 px-2 py-2"><div className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-vio to-blu text-white"><Target size={18} /></div>
          {!collapsed && <span className="font-semibold tracking-tight">Daily Goals</span>}</div>
        <nav className="space-y-1">{NAV.map(([v, l, Icon]) => (
          <button key={v} onClick={() => setView(v)} title={l} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${view === v ? 'bg-gradient-to-r from-vio/20 to-blu/10 text-fg' : 'text-mut hover:bg-fg/5 hover:text-fg'}`}>
            <Icon size={18} className={view === v ? 'text-vio' : ''} />{!collapsed && l}</button>))}</nav>
        <button onClick={() => setCollapsed(!collapsed)} aria-label="Toggle sidebar" className="mt-auto flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-mut hover:bg-fg/5">{collapsed ? <PanelLeft size={18} /> : <><PanelLeftClose size={18} />Collapse</>}</button>
      </motion.aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg/70 px-4 py-3 backdrop-blur-xl md:px-8">
          <h1 className="font-semibold">{NAV.find((n) => n[0] === view)?.[1]}</h1>
          <div className="flex items-center gap-2">
            <button onClick={() => setView('overview')} aria-label="Upcoming reminders" className="relative rounded-xl p-2 text-mut hover:bg-fg/10"><Bell size={18} />
              {upcoming.length > 0 && <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-vio text-[10px] text-white">{upcoming.length}</span>}</button>
            <button onClick={() => setView('settings')} aria-label="Profile and settings" className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-vio to-blu text-sm font-semibold text-white">{(settings.name.trim()[0] ?? 'U').toUpperCase()}</button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl p-4 pb-28 md:p-8">
          {view === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><h2 className="text-3xl font-semibold tracking-tight">{greet}, <span className={grad}>{settings.name.trim() || 'there'}</span></h2>
                  <p className="text-mut">{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p></div>{addBtn}</div>
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="flex items-center gap-5"><Ring p={p} /><div><p className="font-semibold">Daily progress</p><p className="text-sm text-mut">{todays.length ? `${done} of ${todays.length} goals done today` : 'No goals scheduled today'}</p></div></Card>
                <div className="grid grid-cols-2 gap-4 lg:col-span-2">
                  <Stat label="Completed" value={done} icon={<Check size={18} className="text-emerald-400" />} />
                  <Stat label="Pending" value={todays.length - done} icon={<Clock size={18} className="text-amber-400" />} />
                  <Stat label="Total today" value={todays.length} icon={<Target size={18} className="text-blu" />} />
                  <Stat label="Streak" value={`${streak(days, today)} day${streak(days, today) === 1 ? '' : 's'}`} icon={<Flame size={18} className="text-orange-400" />} />
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2"><h2 className="mb-3 font-semibold">Today's goals</h2>{goalList(todays, 'Nothing planned for today. Add your first goal to get started.')}</Card>
                <div className="space-y-4">
                  <Card><h2 className="mb-3 font-semibold">Upcoming reminders</h2>
                    {upcoming.length ? <ul className="space-y-2">{upcoming.map((g) => <li key={g.id} className="flex items-center justify-between rounded-xl bg-fg/5 px-3 py-2 text-sm"><span className="truncate">{g.title}</span><span className="ml-2 inline-flex items-center gap-1 text-blu"><Clock size={12} />{g.reminder}</span></li>)}</ul> : <Empty text="No reminders left for today." />}</Card>
                  {overdue.length > 0 && <Card><h2 className="mb-3 flex items-center gap-2 font-semibold text-rose-400"><AlertTriangle size={16} />Overdue ({overdue.length})</h2>
                    <ul className="space-y-2">{overdue.slice(0, 4).map((g) => <li key={g.id} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{g.title}</span><button onClick={() => move(g.id)} className="shrink-0 text-xs text-vio hover:underline">Move to today</button></li>)}</ul></Card>}
                </div>
              </div>
            </div>
          )}
          {view === 'goals' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-card p-1">{['All', 'Pending', 'Completed', 'High priority'].map((f) => (
                  <button key={f} onClick={() => setFilter(f)} className={`rounded-lg px-3 py-1.5 text-sm transition ${filter === f ? 'bg-vio text-white' : 'text-mut hover:text-fg'}`}>{f}</button>))}</div>{addBtn}</div>
              {goalList(shown, goals.length ? 'No goals match this filter.' : 'You have no goals yet. Add one to begin.')}
            </div>
          )}
          {view === 'review' && <Review data={data} setData={setData} today={today} />}
          {view === 'analytics' && <Analytics goals={goals} today={today} />}
          {view === 'settings' && <SettingsView data={data} setData={setData} toast={toast} onClear={() => setConfirmClear(true)} />}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-line bg-bg/85 px-2 py-2 backdrop-blur-xl md:hidden">
        {NAV.map(([v, l, Icon]) => <button key={v} onClick={() => setView(v)} className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[10px] ${view === v ? 'text-vio' : 'text-mut'}`}><Icon size={20} />{l.split(' ').pop()}</button>)}
      </nav>

      <AnimatePresence>
        {form && <Modal onClose={() => setForm(null)}><GoalForm goal={form === 'new' ? undefined : form} today={today} onSave={save} onClose={() => setForm(null)} /></Modal>}
        {confirmClear && <Modal onClose={() => setConfirmClear(false)}>
          <h2 className="text-lg font-semibold">Clear all data?</h2><p className="mt-2 text-sm text-mut">This permanently deletes all goals, reviews and settings from this browser. Export a backup first if you might need it.</p>
          <div className="mt-5 flex justify-end gap-2"><button className={ghost} onClick={() => setConfirmClear(false)}>Cancel</button>
            <button className={`${btn} bg-rose-500 text-white hover:bg-rose-600`} onClick={() => { localRepo.clear(); sent.current.clear(); setData(emptyData()); setConfirmClear(false); toast('All data cleared') }}>Delete everything</button></div></Modal>}
      </AnimatePresence>
      <div className="fixed right-4 top-16 z-50 space-y-2" aria-live="polite">
        <AnimatePresence>{toasts.map((t) => (
          <motion.div key={t.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} className="flex max-w-xs items-center gap-2 rounded-xl border border-line bg-bg px-4 py-3 text-sm shadow-xl">
            <Bell size={16} className="shrink-0 text-vio" /><span className="flex-1">{t.text}</span>
            <button aria-label="Dismiss" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="text-mut"><X size={14} /></button></motion.div>))}</AnimatePresence>
      </div>
    </div>
  )
}