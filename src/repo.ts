import type { AppData, Goal } from './types'

const KEY = 'dgt:data'
export const VERSION = 1

export const emptyData = (): AppData => ({
  version: 1,
  goals: [],
  reasons: {},
  notified: [],
  settings: { name: '', theme: 'dark', notify: true },
})

const isGoal = (g: unknown): g is Goal => {
  const o = g as Goal
  return !!o && typeof o.id === 'string' && typeof o.title === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) && typeof o.completed === 'boolean'
}

/** Validates and normalises a JSON string. Throws a readable Error when invalid. */
export function parse(json: string): AppData {
  let o: Partial<AppData>
  try { o = JSON.parse(json) } catch { throw new Error('File is not valid JSON') }
  if (!o || typeof o !== 'object' || o.version !== VERSION) throw new Error('Unsupported or invalid data file')
  const d = emptyData()
  return {
    ...d,
    goals: (Array.isArray(o.goals) ? o.goals : []).filter(isGoal).map((g) => ({
      description: '', category: 'General', priority: 'medium', reminder: '', createdAt: new Date().toISOString(), ...(g as Partial<Goal>),
    }) as Goal),
    reasons: o.reasons && typeof o.reasons === 'object' ? o.reasons : {},
    notified: Array.isArray(o.notified) ? o.notified : [],
    settings: { ...d.settings, ...o.settings },
  }
}

/** Storage contract. A Supabase implementation can replace `localRepo` without touching the UI. */
export interface Repo {
  load(): AppData
  save(d: AppData): void
  clear(): void
}

export const localRepo: Repo = {
  load() {
    try {
      const raw = localStorage.getItem(KEY)
      return raw ? parse(raw) : emptyData()
    } catch (e) {
      console.warn('Could not read saved data, starting fresh', e)
      return emptyData()
    }
  },
  save(d) {
    try { localStorage.setItem(KEY, JSON.stringify(d)) } catch (e) { console.warn('Could not save data', e) }
  },
  clear() {
    try { localStorage.removeItem(KEY) } catch (e) { console.warn('Could not clear data', e) }
  },
}