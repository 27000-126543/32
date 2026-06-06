import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { BusRoute, Bus, Driver, ScheduleTask, ChargingPile, WorkOrder } from '@/types'
import { readData, writeData } from '@/utils/storage'
import { v4 as uuidv4 } from 'uuid'
import { generateDailySchedule, adjustScheduleForDelay } from '@/algorithms/busSchedule'
import { useNotificationStore } from './notification'

const MOCK_ROUTES: BusRoute[] = [
  {
    id: 'r1', routeNumber: '1路', routeName: '火车站-市政府',
    startStation: '火车站', endStation: '市政府',
    stations: ['火车站', '人民广场', '中山路', '王府井', '市政府'],
    intersections: ['1', '2', '6'],
    operatingHours: { start: '05:30', end: '22:30' },
    baseInterval: 8, color: '#E53935'
  },
  {
    id: 'r2', routeNumber: '300路', routeName: '三环环线',
    startStation: '国贸', endStation: '国贸',
    stations: ['国贸', '三元桥', '中关村', '西直门', '金融街', '国贸'],
    intersections: ['3', '8', '4', '5', '7'],
    operatingHours: { start: '05:00', end: '23:00' },
    baseInterval: 6, color: '#1E88E5'
  },
  {
    id: 'r3', routeNumber: '105路', routeName: '海淀-朝阳',
    startStation: '中关村', endStation: '国贸',
    stations: ['中关村', '海淀黄庄', '西直门', '金融街', '王府井', '国贸'],
    intersections: ['4', '5', '7', '2', '3'],
    operatingHours: { start: '06:00', end: '21:30' },
    baseInterval: 10, color: '#43A047'
  },
]

const MOCK_BUSES: Bus[] = [
  { id: 'b1', plateNumber: '京A12345', vehicleModel: 'BYD-K9', routeId: 'r1', chargeMode: 'plug_in', maxRange: 300, currentRange: 220, batteryLevel: 73, status: 'running', currentLatitude: 39.9050, currentLongitude: 116.4080, lastStation: '人民广场', nextStation: '中山路', delayMinutes: 2 },
  { id: 'b2', plateNumber: '京A12346', vehicleModel: 'BYD-K9', routeId: 'r1', chargeMode: 'plug_in', maxRange: 300, currentRange: 180, batteryLevel: 60, status: 'running', currentLatitude: 39.9080, currentLongitude: 116.4100, lastStation: '王府井', nextStation: '市政府', delayMinutes: 0 },
  { id: 'b3', plateNumber: '京A22345', vehicleModel: '宇通E12', routeId: 'r2', chargeMode: 'plug_in', maxRange: 350, currentRange: 280, batteryLevel: 80, status: 'running', currentLatitude: 39.9630, currentLongitude: 116.4530, lastStation: '三元桥', nextStation: '中关村', delayMinutes: -1 },
  { id: 'b4', plateNumber: '京A22346', vehicleModel: '宇通E12', routeId: 'r2', chargeMode: 'battery_swap', maxRange: 350, currentRange: 90, batteryLevel: 26, status: 'charging' },
  { id: 'b5', plateNumber: '京A32345', vehicleModel: '福田BJ6123', routeId: 'r3', chargeMode: 'plug_in', maxRange: 280, currentRange: 200, batteryLevel: 71, status: 'running', currentLatitude: 39.9850, currentLongitude: 116.3080, lastStation: '中关村', nextStation: '海淀黄庄', delayMinutes: 7 },
  { id: 'b6', plateNumber: '京A32346', vehicleModel: '福田BJ6123', routeId: 'r3', chargeMode: 'hybrid', maxRange: 500, currentRange: 380, batteryLevel: 76, status: 'idle' },
]

const MOCK_DRIVERS: Driver[] = [
  { id: 'd1', name: '张师傅', employeeNumber: 'DR001', phone: '13800138001', licenseType: 'A1', maxWorkHours: 8, workedHoursToday: 5.5, status: 'working' },
  { id: 'd2', name: '李师傅', employeeNumber: 'DR002', phone: '13800138002', licenseType: 'A1', maxWorkHours: 8, workedHoursToday: 3, status: 'working' },
  { id: 'd3', name: '王师傅', employeeNumber: 'DR003', phone: '13800138003', licenseType: 'A1', maxWorkHours: 8, workedHoursToday: 0, status: 'available' },
  { id: 'd4', name: '赵师傅', employeeNumber: 'DR004', phone: '13800138004', licenseType: 'A1', maxWorkHours: 8, workedHoursToday: 7.5, status: 'resting' },
  { id: 'd5', name: '刘师傅', employeeNumber: 'DR005', phone: '13800138005', licenseType: 'A1', maxWorkHours: 8, workedHoursToday: 0, status: 'available' },
  { id: 'd6', name: '陈师傅', employeeNumber: 'DR006', phone: '13800138006', licenseType: 'A1', maxWorkHours: 8, workedHoursToday: 4, status: 'working' },
]

const MOCK_PILES: ChargingPile[] = [
  { id: 'p1', stationName: '火车站充电站', totalSlots: 10, occupiedSlots: 6, availableSlots: 4 },
  { id: 'p2', stationName: '中关村充电站', totalSlots: 8, occupiedSlots: 3, availableSlots: 5 },
  { id: 'p3', stationName: '国贸充电站', totalSlots: 12, occupiedSlots: 8, availableSlots: 4 },
]

export const useBusStore = defineStore('bus', () => {
  const routes = ref<BusRoute[]>([])
  const buses = ref<Bus[]>([])
  const drivers = ref<Driver[]>([])
  const schedules = ref<ScheduleTask[]>([])
  const chargingPiles = ref<ChargingPile[]>([])
  const workOrders = ref<WorkOrder[]>([])

  async function loadData() {
    routes.value = await readData<BusRoute[]>('routes', MOCK_ROUTES)
    buses.value = await readData<Bus[]>('buses', MOCK_BUSES)
    drivers.value = await readData<Driver[]>('drivers', MOCK_DRIVERS)
    schedules.value = await readData<ScheduleTask[]>('schedules', [])
    chargingPiles.value = await readData<ChargingPile[]>('chargingPiles', MOCK_PILES)
    workOrders.value = await readData<WorkOrder[]>('workOrders', [])

    if (routes.value.length === 0) {
      routes.value = MOCK_ROUTES
    }
    if (buses.value.length === 0) {
      buses.value = MOCK_BUSES
    }
    if (drivers.value.length === 0) {
      drivers.value = MOCK_DRIVERS
    }
    if (chargingPiles.value.length === 0) {
      chargingPiles.value = MOCK_PILES
    }
    if (schedules.value.length === 0) {
      generateDailyScheduleData()
    }
    await saveData()
  }

  async function saveData() {
    await writeData('routes', JSON.parse(JSON.stringify(routes.value)))
    await writeData('buses', JSON.parse(JSON.stringify(buses.value)))
    await writeData('drivers', JSON.parse(JSON.stringify(drivers.value)))
    await writeData('schedules', JSON.parse(JSON.stringify(schedules.value)))
    await writeData('chargingPiles', JSON.parse(JSON.stringify(chargingPiles.value)))
    await writeData('workOrders', JSON.parse(JSON.stringify(workOrders.value)))
  }

  function generateDailyScheduleData() {
    const tasks: ScheduleTask[] = []
    for (const route of routes.value) {
      const routeTasks = generateDailySchedule(route, buses.value.filter(b => b.routeId === route.id), drivers.value, chargingPiles.value)
      tasks.push(...routeTasks)
    }
    schedules.value = tasks
    saveData()

    const notifStore = useNotificationStore()
    notifStore.push('success', 'schedule', '排班已生成', `共生成 ${tasks.length} 条发车任务，等待司机确认。`)
  }

  function addRoute(data: Omit<BusRoute, 'id'>) {
    const item: BusRoute = { ...data, id: uuidv4() }
    routes.value.push(item)
    saveData()
    return item
  }

  function updateRoute(id: string, data: Partial<BusRoute>) {
    const idx = routes.value.findIndex(r => r.id === id)
    if (idx !== -1) {
      routes.value[idx] = { ...routes.value[idx], ...data }
      saveData()
    }
  }

  function deleteRoute(id: string) {
    routes.value = routes.value.filter(r => r.id !== id)
    saveData()
  }

  function addBus(data: Omit<Bus, 'id'>) {
    const item: Bus = { ...data, id: uuidv4() }
    buses.value.push(item)
    saveData()
    return item
  }

  function updateBus(id: string, data: Partial<Bus>) {
    const idx = buses.value.findIndex(b => b.id === id)
    if (idx !== -1) {
      buses.value[idx] = { ...buses.value[idx], ...data }
      saveData()
    }
  }

  function deleteBus(id: string) {
    buses.value = buses.value.filter(b => b.id !== id)
    saveData()
  }

  function addDriver(data: Omit<Driver, 'id'>) {
    const item: Driver = { ...data, id: uuidv4() }
    drivers.value.push(item)
    saveData()
    return item
  }

  function updateDriver(id: string, data: Partial<Driver>) {
    const idx = drivers.value.findIndex(d => d.id === id)
    if (idx !== -1) {
      drivers.value[idx] = { ...drivers.value[idx], ...data }
      saveData()
    }
  }

  function confirmSchedule(taskId: string) {
    const task = schedules.value.find(s => s.id === taskId)
    const notifStore = useNotificationStore()
    if (task) {
      const driver = drivers.value.find(d => d.id === task.driverId)
      const route = routes.value.find(r => r.id === task.routeId)
      const bus = buses.value.find(b => b.id === task.busId)
      task.confirmed = true
      task.status = 'confirmed'
      saveData()
      notifStore.push('success', 'schedule', '司机已确认排班',
        `${driver?.name || '司机'} 已确认 ${route?.routeNumber || ''} ${task.departureTime} 发车任务（车辆:${bus?.plateNumber || ''}）`,
        { targetId: taskId })
    }
  }

  function requestAdjustment(taskId: string, reason: string) {
    const task = schedules.value.find(s => s.id === taskId)
    const notifStore = useNotificationStore()
    if (task) {
      const driver = drivers.value.find(d => d.id === task.driverId)
      const route = routes.value.find(r => r.id === task.routeId)
      task.status = 'adjustment_requested'
      task.adjustmentReason = reason
      saveData()
      notifStore.push('warning', 'schedule', '司机申请调班',
        `${driver?.name || '司机'} 申请调整 ${route?.routeNumber || ''} ${task.departureTime} 班次，原因: ${reason}，等待调度主管审批。`,
        { targetId: taskId })
    }
  }

  function approveAdjustment(taskId: string, approve: boolean) {
    const task = schedules.value.find(s => s.id === taskId)
    const notifStore = useNotificationStore()
    if (task) {
      const driver = drivers.value.find(d => d.id === task.driverId)
      const route = routes.value.find(r => r.id === task.routeId)
      task.approved = approve
      task.status = approve ? 'pending' : 'confirmed'
      saveData()
      notifStore.push(
        approve ? 'success' : 'info',
        'schedule',
        approve ? '调班申请已批准' : '调班申请已驳回',
        `${driver?.name || '司机'} 的 ${route?.routeNumber || ''} ${task.departureTime} 班次调班申请已${approve ? '批准，请重新排班。' : '驳回，请按原计划执行。'}`,
        { targetId: taskId }
      )
    }
  }

  function addWorkOrder(data: Omit<WorkOrder, 'id' | 'createdAt' | 'status'>) {
    const item: WorkOrder = {
      ...data,
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      status: 'open'
    }
    workOrders.value.push(item)
    saveData()

    const notifStore = useNotificationStore()
    notifStore.push('warning', 'system', `维修工单已创建 - ${data.targetName}`,
      `工单已派发给 ${data.assignedTeam}，优先级: ${data.priority}`,
      { targetId: item.id, targetName: data.targetName })

    return item
  }

  function updateWorkOrder(id: string, data: Partial<WorkOrder>) {
    const idx = workOrders.value.findIndex(w => w.id === id)
    if (idx !== -1) {
      if (data.status === 'completed' && !workOrders.value[idx].completedAt) {
        data.completedAt = new Date().toISOString()
      }
      workOrders.value[idx] = { ...workOrders.value[idx], ...data }
      saveData()
    }
  }

  function simulateBusUpdate() {
    const notifStore = useNotificationStore()
    const newlyDelayedBusIds: string[] = []

    buses.value.forEach(bus => {
      if (bus.status === 'running') {
        const prevDelay = bus.delayMinutes || 0
        bus.delayMinutes = Math.floor((Math.random() - 0.25) * 14)
        bus.currentRange = Math.max(0, bus.currentRange - Math.floor(Math.random() * 3))
        bus.batteryLevel = Math.max(0, Math.min(100, Math.floor((bus.currentRange / bus.maxRange) * 100)))
        if (bus.currentLatitude && bus.currentLongitude) {
          bus.currentLatitude += (Math.random() - 0.5) * 0.002
          bus.currentLongitude += (Math.random() - 0.5) * 0.002
        }
        const route = routes.value.find(r => r.id === bus.routeId)
        if (prevDelay <= 5 && (bus.delayMinutes || 0) > 5) {
          newlyDelayedBusIds.push(bus.id)
          const routeTasks = schedules.value.filter(t => t.routeId === bus.routeId && t.status !== 'completed')
          if (routeTasks.length > 0 && route) {
            const adjusted = adjustScheduleForDelay(route, routeTasks, bus.delayMinutes || 0)
            adjusted.forEach(t => {
              const idx = schedules.value.findIndex(s => s.id === t.id)
              if (idx !== -1) {
                schedules.value[idx] = t
              }
            })
          }
          notifStore.push(
            'warning',
            'bus_delay',
            `公交晚点预警 - ${bus.plateNumber}`,
            `${route?.routeNumber || ''} ${bus.plateNumber} 晚点 ${bus.delayMinutes} 分钟，已自动调整后续 ${routeTasks.length} 个班次的发车间隔并推送调度指令到司机终端。`,
            { targetId: bus.id, targetName: bus.plateNumber }
          )
        }
      }
    })

    saveData()
  }

  const runningBuses = computed(() => buses.value.filter(b => b.status === 'running'))
  const delayedBuses = computed(() => buses.value.filter(b => (b.delayMinutes || 0) > 5))
  const onTimeRate = computed(() => {
    const running = runningBuses.value
    if (running.length === 0) return 100
    const onTime = running.filter(b => (b.delayMinutes || 0) <= 2 && (b.delayMinutes || 0) >= -2)
    return Math.round((onTime.length / running.length) * 100)
  })

  const pendingOrders = computed(() => workOrders.value.filter(w => w.status === 'open' || w.status === 'in_progress'))

  const pendingApprovals = computed(() => schedules.value.filter(s => s.status === 'adjustment_requested'))

  return {
    routes,
    buses,
    drivers,
    schedules,
    chargingPiles,
    workOrders,
    loadData,
    saveData,
    generateDailyScheduleData,
    addRoute,
    updateRoute,
    deleteRoute,
    addBus,
    updateBus,
    deleteBus,
    addDriver,
    updateDriver,
    confirmSchedule,
    requestAdjustment,
    approveAdjustment,
    addWorkOrder,
    updateWorkOrder,
    simulateBusUpdate,
    runningBuses,
    delayedBuses,
    onTimeRate,
    pendingOrders,
    pendingApprovals
  }
})
