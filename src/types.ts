export type Priority = 'low' | 'medium' | 'high'

export interface Goal {
  id: string
  title: string
  description: string
  category: string
  priority: Priority
  /** Deadline / day the goal belongs to, YYYY-MM-DD (local time) */
  date: string
  /** Optional reminder time HH:MM on `date` */
  reminder: string
  completed: boolean
  completedAt?: string
  createdAt: string
}

export interface Settings {
  name: string
  theme: 'dark' | 'light'
  notify: boolean
}

export interface AppData {
  version: 1
  goals: Goal[]
  /** Reasons for incomplete goals, keyed by goal id */
  reasons: Record<string, string>
  /** Reminder keys already fired (prevents duplicates) */
  notified: string[]
  settings: Settings
}