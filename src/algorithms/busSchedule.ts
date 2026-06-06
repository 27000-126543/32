import { v4 as uuidv4 } from 'uuid'
import type { BusRoute, Bus, Driver, ScheduleTask, ChargingPile } from '@/types'

function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number)
  return h * 60 + m
}

function minutesToTimeStr(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24
  const m = minutes % 60
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`
}

function getPassengerMultiplier(hour: number): number {
  if (hour >= 7 && hour <= 9) return 2.0
  if (hour >= 17 && hour <= 19) return 1.8
  if (hour >= 11 && hour <= 13) return 1.3
  if (hour >= 22 || hour <= 5) return 0.4
  return 1.0
}

function getDynamicInterval(baseInterval: number, hour: number): number {
  const mult = getPassengerMultiplier(hour)
  return Math.max(3, Math.round(baseInterval / mult))
}

export function generateDailySchedule(
  route: BusRoute,
  routeBuses: Bus[],
  allDrivers: Driver[],
  piles: ChargingPile[]
): ScheduleTask[] {
  const tasks: ScheduleTask[] = []
  const availableBuses = routeBuses.filter(b => b.status !== 'maintenance')
  const availableDrivers = allDrivers.filter(d => d.status === 'available' || d.status === 'working')

  if (availableBuses.length === 0 || availableDrivers.length === 0) {
    return tasks
  }

  const startMin = parseTimeToMinutes(route.operatingHours.start)
  const endMin = parseTimeToMinutes(route.operatingHours.end)
  const estimatedDuration = 60

  let busIdx = 0
  let driverIdx = 0
  const busLastTrip: Record<string, number> = {}
  const driverLastTrip: Record<string, number> = {}
  const driverHours: Record<string, number> = {}

  availableDrivers.forEach(d => {
    driverHours[d.id] = d.workedHoursToday
  })

  for (let t = startMin; t < endMin; ) {
    const hour = Math.floor(t / 60)
    const interval = getDynamicInterval(route.baseInterval, hour)

    let assignedBus: Bus | null = null
    for (let i = 0; i < availableBuses.length; i++) {
      const b = availableBuses[(busIdx + i) % availableBuses.length]
      const lastT = busLastTrip[b.id] || -999
      if (t - lastT >= estimatedDuration + 5) {
        if (b.currentRange > 50) {
          assignedBus = b
          busIdx = (busIdx + i + 1) % availableBuses.length
          break
        }
      }
    }
    if (!assignedBus) assignedBus = availableBuses[busIdx % availableBuses.length]

    let assignedDriver: Driver | null = null
    for (let i = 0; i < availableDrivers.length; i++) {
      const d = availableDrivers[(driverIdx + i) % availableDrivers.length]
      const lastT = driverLastTrip[d.id] || -999
      const hoursUsed = driverHours[d.id] || 0
      if (t - lastT >= estimatedDuration && hoursUsed + estimatedDuration / 60 <= d.maxWorkHours) {
        assignedDriver = d
        driverIdx = (driverIdx + i + 1) % availableDrivers.length
        break
      }
    }
    if (!assignedDriver) assignedDriver = availableDrivers[driverIdx % availableDrivers.length]

    const arrival = Math.min(endMin, t + estimatedDuration)
    tasks.push({
      id: uuidv4(),
      routeId: route.id,
      busId: assignedBus.id,
      driverId: assignedDriver.id,
      departureTime: minutesToTimeStr(t),
      arrivalTime: minutesToTimeStr(arrival),
      confirmed: false,
      status: 'pending'
    })

    busLastTrip[assignedBus.id] = t
    driverLastTrip[assignedDriver.id] = t
    driverHours[assignedDriver.id] = (driverHours[assignedDriver.id] || 0) + estimatedDuration / 60

    t += interval
  }

  return tasks
}

export function adjustScheduleForDelay(
  route: BusRoute,
  tasks: ScheduleTask[],
  delayMinutes: number
): ScheduleTask[] {
  if (delayMinutes <= 5) return tasks

  const adjustment = Math.max(1, Math.floor(delayMinutes / 5))
  return tasks.map(task => {
    if (task.status === 'completed') return task
    const [h, m] = task.departureTime.split(':').map(Number)
    const newMin = Math.min(1439, h * 60 + m - adjustment)
    return {
      ...task,
      departureTime: minutesToTimeStr(newMin),
      arrivalTime: minutesToTimeStr(Math.min(1439, newMin + 60))
    }
  })
}

export function checkChargingNeed(bus: Bus, piles: ChargingPile[]): boolean {
  return bus.currentRange < 80 && piles.some(p => p.availableSlots > 0)
}
