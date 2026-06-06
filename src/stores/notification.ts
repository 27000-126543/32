import { defineStore } from 'pinia'
import { ref } from 'vue'
import { readData, writeData } from '@/utils/storage'
import { v4 as uuidv4 } from 'uuid'

export type SystemNotificationLevel = 'info' | 'success' | 'warning' | 'danger'
export type SystemNotificationCategory =
  | 'signal_timing'
  | 'bus_delay'
  | 'congestion'
  | 'signal_fault'
  | 'schedule'
  | 'system'

export interface SystemNotification {
  id: string
  level: SystemNotificationLevel
  category: SystemNotificationCategory
  title: string
  description: string
  targetId?: string
  targetName?: string
  timestamp: string
  read: boolean
}

export const useNotificationStore = defineStore('notification', () => {
  const notifications = ref<SystemNotification[]>([])

  async function loadData() {
    const data = await readData<SystemNotification[]>('notifications', [])
    notifications.value = data
  }

  async function save() {
    await writeData('notifications', notifications.value)
  }

  function push(
    level: SystemNotificationLevel,
    category: SystemNotificationCategory,
    title: string,
    description: string,
    meta?: { targetId?: string; targetName?: string }
  ) {
    const item: SystemNotification = {
      id: uuidv4(),
      level,
      category,
      title,
      description,
      targetId: meta?.targetId,
      targetName: meta?.targetName,
      timestamp: new Date().toISOString(),
      read: false
    }
    notifications.value.unshift(item)
    if (notifications.value.length > 200) {
      notifications.value = notifications.value.slice(0, 200)
    }
    save()
    return item
  }

  function markAllRead() {
    notifications.value.forEach(n => (n.read = true))
    save()
  }

  function getRecent(limit = 20) {
    return notifications.value.slice(0, limit)
  }

  function getUnreadCount() {
    return notifications.value.filter(n => !n.read).length
  }

  return {
    notifications,
    loadData,
    save,
    push,
    markAllRead,
    getRecent,
    getUnreadCount
  }
})
