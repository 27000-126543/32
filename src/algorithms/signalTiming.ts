import { v4 as uuidv4 } from 'uuid'
import type { Intersection, SignalTiming, SignalPhase, TrafficFlowData, TimeSlot } from '@/types'

function getTimeSlot(): TimeSlot {
  const hour = new Date().getHours()
  if (hour >= 7 && hour <= 9) return 'morning_peak'
  if (hour >= 17 && hour <= 19) return 'evening_peak'
  if (hour >= 22 || hour <= 5) return 'night'
  return 'normal'
}

function calculateBaseCycle(vehicleCount: number, lanes: number, pedestrianCount: number): number {
  const saturationFlow = lanes * 1800
  const vToCRatio = vehicleCount / saturationFlow
  const pedestrianFactor = Math.min(1.5, 1 + pedestrianCount / 500)

  if (vToCRatio < 0.5) return 60
  if (vToCRatio < 0.7) return 90
  if (vToCRatio < 0.9) return 120
  return Math.min(180, 120 + Math.floor(vToCRatio * 60) * pedestrianFactor)
}

function getPhaseWeights(timeSlot: TimeSlot, hasBusPriority: boolean, hasEmergency: boolean): Record<string, number> {
  const base: Record<string, number> = {
    '南北直行': 0.3,
    '南北左转': 0.2,
    '东西直行': 0.3,
    '东西左转': 0.2
  }

  if (timeSlot === 'morning_peak') {
    base['南北直行'] = 0.35
    base['东西直行'] = 0.25
  } else if (timeSlot === 'evening_peak') {
    base['南北直行'] = 0.25
    base['东西直行'] = 0.35
  } else if (timeSlot === 'night') {
    base['南北直行'] = 0.4
    base['东西直行'] = 0.4
    base['南北左转'] = 0.1
    base['东西左转'] = 0.1
  }

  if (hasBusPriority) {
    base['东西直行'] += 0.1
    base['南北直行'] += 0.05
    const sum = Object.values(base).reduce((a, b) => a + b, 0)
    Object.keys(base).forEach(k => base[k] = base[k] / sum)
  }

  if (hasEmergency) {
    base['南北直行'] = 0.6
    base['东西直行'] = 0.2
    base['南北左转'] = 0.1
    base['东西左转'] = 0.1
  }

  return base
}

export function generateSignalTiming(
  intersection: Intersection,
  recentFlows: TrafficFlowData[],
  options?: { busPriority?: boolean; emergency?: boolean; specialEvent?: boolean }
): SignalTiming {
  const busPriority = options?.busPriority ?? false
  const emergency = options?.emergency ?? false
  const specialEvent = options?.specialEvent ?? false

  const timeSlot = getTimeSlot()
  const avgVehicleCount = recentFlows.length > 0
    ? recentFlows.reduce((s, f) => s + f.vehicleCount, 0) / recentFlows.length
    : 400
  const avgPedestrianCount = recentFlows.length > 0
    ? recentFlows.reduce((s, f) => s + f.pedestrianCount, 0) / recentFlows.length
    : 100

  let cycleLength = calculateBaseCycle(avgVehicleCount, intersection.lanes, avgPedestrianCount)

  if (specialEvent) cycleLength = Math.min(200, cycleLength * 1.2)
  if (emergency) cycleLength = 40

  const allRedTime = 3
  const yellowTime = 3
  const effectiveCycle = cycleLength - 4 * (yellowTime + allRedTime)

  const weights = getPhaseWeights(timeSlot, busPriority, emergency)
  const directions = ['南北直行', '南北左转', '东西直行', '东西左转']

  const phases: SignalPhase[] = directions.map(direction => {
    const greenTime = emergency ? (direction === '南北直行' ? 25 : 5) : Math.max(8, Math.floor(effectiveCycle * weights[direction]))
    return {
      direction,
      greenTime,
      yellowTime: emergency ? 2 : yellowTime,
      redTime: cycleLength - greenTime - yellowTime
    }
  })

  return {
    id: uuidv4(),
    intersectionId: intersection.id,
    intersectionName: intersection.name,
    cycleLength,
    phases,
    generatedAt: new Date().toISOString(),
    timeSlot,
    isBusPriority: busPriority,
    isEmergencyOverride: emergency
  }
}

export function recalculateCongestedTiming(intersection: Intersection, flows: TrafficFlowData[]): SignalTiming {
  return generateSignalTiming(intersection, flows, { specialEvent: true })
}
