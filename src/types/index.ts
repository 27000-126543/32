export interface Intersection {
  id: string
  name: string
  latitude: number
  longitude: number
  lanes: number
  signalType: 'fixed' | 'adaptive' | 'smart'
  area: string
  status: 'normal' | 'congested' | 'fault'
  congestionLevel?: number
  lastUpdated: string
}

export interface SignalPhase {
  direction: string
  greenTime: number
  yellowTime: number
  redTime: number
}

export interface SignalTiming {
  id: string
  intersectionId: string
  intersectionName: string
  cycleLength: number
  phases: SignalPhase[]
  generatedAt: string
  timeSlot: 'morning_peak' | 'evening_peak' | 'normal' | 'night'
  isBusPriority: boolean
  isEmergencyOverride: boolean
}

export interface BusRoute {
  id: string
  routeNumber: string
  routeName: string
  startStation: string
  endStation: string
  stations: string[]
  intersections: string[]
  operatingHours: {
    start: string
    end: string
  }
  baseInterval: number
  color: string
}

export type ChargeMode = 'plug_in' | 'battery_swap' | 'hybrid'
export type BusStatus = 'idle' | 'running' | 'charging' | 'maintenance'

export interface Bus {
  id: string
  plateNumber: string
  vehicleModel: string
  routeId: string
  chargeMode: ChargeMode
  maxRange: number
  currentRange: number
  batteryLevel: number
  status: BusStatus
  currentLatitude?: number
  currentLongitude?: number
  lastStation?: string
  nextStation?: string
  delayMinutes?: number
}

export interface Driver {
  id: string
  name: string
  employeeNumber: string
  phone: string
  licenseType: string
  maxWorkHours: number
  workedHoursToday: number
  status: 'available' | 'working' | 'resting' | 'leave'
}

export interface ScheduleTask {
  id: string
  routeId: string
  busId: string
  driverId: string
  departureTime: string
  arrivalTime: string
  confirmed: boolean
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'adjustment_requested'
  adjustmentReason?: string
  approved?: boolean
}

export interface WorkOrder {
  id: string
  type: 'signal_repair' | 'bus_maintenance'
  targetId: string
  targetName: string
  description: string
  priority: 'low' | 'medium' | 'high' | 'critical'
  status: 'open' | 'in_progress' | 'completed' | 'closed'
  assignedTeam: string
  createdAt: string
  completedAt?: string
}

export type TimeSlot = 'morning_peak' | 'evening_peak' | 'normal' | 'night'

export interface TrafficFlowData {
  intersectionId: string
  timestamp: string
  vehicleCount: number
  pedestrianCount: number
  averageSpeed: number
  queueLength: number
  timeSlot: TimeSlot
}

export interface StatisticsRecord {
  id: string
  date: string
  area?: string
  routeId?: string
  timeSlot: TimeSlot
  averageSpeed: number
  intersectionThroughput: number
  busOnTimeRate: number
  signalFaultRate: number
  congestionDuration: number
}

export interface ChargingPile {
  id: string
  stationName: string
  totalSlots: number
  occupiedSlots: number
  availableSlots: number
}

export interface SpecialEvent {
  id: string
  name: string
  description: string
  startTime: string
  endTime: string
  affectedAreas: string[]
  affectedRoutes: string[]
  priority: 'low' | 'medium' | 'high'
}
