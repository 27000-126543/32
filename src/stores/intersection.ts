import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { Intersection, SignalTiming, TrafficFlowData } from '@/types'
import { readData, writeData } from '@/utils/storage'
import { v4 as uuidv4 } from 'uuid'
import { generateSignalTiming } from '@/algorithms/signalTiming'
import { useNotificationStore } from './notification'

const MOCK_INTERSECTIONS: Intersection[] = [
  { id: '1', name: '人民大道-中山路', latitude: 39.9042, longitude: 116.4074, lanes: 8, signalType: 'smart', area: '东城区', status: 'normal', lastUpdated: new Date().toISOString() },
  { id: '2', name: '长安街-王府井', latitude: 39.9087, longitude: 116.4108, lanes: 10, signalType: 'smart', area: '东城区', status: 'normal', lastUpdated: new Date().toISOString() },
  { id: '3', name: '建国门外-国贸', latitude: 39.9095, longitude: 116.4605, lanes: 12, signalType: 'smart', area: '朝阳区', status: 'congested', congestionLevel: 3, lastUpdated: new Date().toISOString() },
  { id: '4', name: '中关村大街-海淀路', latitude: 39.9847, longitude: 116.3074, lanes: 8, signalType: 'adaptive', area: '海淀区', status: 'normal', lastUpdated: new Date().toISOString() },
  { id: '5', name: '西直门南大街', latitude: 39.9415, longitude: 116.3554, lanes: 6, signalType: 'adaptive', area: '西城区', status: 'fault', lastUpdated: new Date().toISOString() },
  { id: '6', name: '东直门-东二环', latitude: 39.9423, longitude: 116.4348, lanes: 10, signalType: 'smart', area: '东城区', status: 'normal', lastUpdated: new Date().toISOString() },
  { id: '7', name: '金融街-阜成门', latitude: 39.9198, longitude: 116.3590, lanes: 6, signalType: 'fixed', area: '西城区', status: 'normal', lastUpdated: new Date().toISOString() },
  { id: '8', name: '三元桥-机场高速', latitude: 39.9628, longitude: 116.4526, lanes: 12, signalType: 'smart', area: '朝阳区', status: 'congested', congestionLevel: 2, lastUpdated: new Date().toISOString() },
]

export const useIntersectionStore = defineStore('intersection', () => {
  const intersections = ref<Intersection[]>([])
  const signalTimings = ref<SignalTiming[]>([])
  const trafficFlows = ref<TrafficFlowData[]>([])

  async function loadData() {
    intersections.value = await readData<Intersection[]>('intersections', MOCK_INTERSECTIONS)
    signalTimings.value = await readData<SignalTiming[]>('signalTimings', [])
    trafficFlows.value = await readData<TrafficFlowData[]>('trafficFlows', [])

    if (intersections.value.length === 0) {
      intersections.value = MOCK_INTERSECTIONS
      await saveData()
    }
    if (trafficFlows.value.length === 0) {
      seedTrafficFlows()
    }
    if (signalTimings.value.length === 0) {
      regenerateAllTimings()
    }
  }

  function seedTrafficFlows() {
    const now = new Date()
    const flows: TrafficFlowData[] = []
    for (const it of intersections.value) {
      for (let i = 0; i < 24; i++) {
        const hour = i
        let slot: TrafficFlowData['timeSlot'] = 'normal'
        if (hour >= 7 && hour <= 9) slot = 'morning_peak'
        else if (hour >= 17 && hour <= 19) slot = 'evening_peak'
        else if (hour >= 22 || hour <= 5) slot = 'night'

        const baseCount = slot === 'morning_peak' || slot === 'evening_peak' ? 800 : slot === 'night' ? 100 : 400
        flows.push({
          intersectionId: it.id,
          timestamp: new Date(now.getTime() - (24 - i) * 3600000).toISOString(),
          vehicleCount: Math.floor(baseCount + Math.random() * baseCount * 0.5),
          pedestrianCount: Math.floor(baseCount * 0.2 + Math.random() * 100),
          averageSpeed: slot === 'normal' ? 35 + Math.random() * 10 : slot === 'night' ? 50 + Math.random() * 15 : 15 + Math.random() * 10,
          queueLength: slot === 'morning_peak' || slot === 'evening_peak' ? 20 + Math.floor(Math.random() * 30) : 5 + Math.floor(Math.random() * 10),
          timeSlot: slot
        })
      }
    }
    trafficFlows.value = flows
    saveData()
  }

  async function saveData() {
    await writeData('intersections', JSON.parse(JSON.stringify(intersections.value)))
    await writeData('signalTimings', JSON.parse(JSON.stringify(signalTimings.value)))
    await writeData('trafficFlows', JSON.parse(JSON.stringify(trafficFlows.value)))
  }

  function addIntersection(data: Omit<Intersection, 'id' | 'lastUpdated'>) {
    const item: Intersection = {
      ...data,
      id: uuidv4(),
      lastUpdated: new Date().toISOString()
    }
    intersections.value.push(item)

    const now = new Date()
    for (let i = 0; i < 24; i++) {
      const slot = getSlotByHour(i)
      trafficFlows.value.push({
        intersectionId: item.id,
        timestamp: new Date(now.getTime() - (24 - i) * 3600000).toISOString(),
        vehicleCount: Math.floor(Math.random() * 400 + 200),
        pedestrianCount: Math.floor(Math.random() * 80 + 30),
        averageSpeed: Math.floor(Math.random() * 20 + 30),
        queueLength: Math.floor(Math.random() * 10 + 3),
        timeSlot: slot
      })
    }

    regenerateTimingForIntersection(item.id)
    saveData()

    const notifStore = useNotificationStore()
    notifStore.push('info', 'system', `新增路口「${item.name}」`, `已自动为该路口生成初始信号配时方案`, { targetId: item.id, targetName: item.name })

    return item
  }

  function updateIntersection(id: string, data: Partial<Intersection>) {
    const idx = intersections.value.findIndex(i => i.id === id)
    if (idx !== -1) {
      const old = intersections.value[idx]
      intersections.value[idx] = { ...intersections.value[idx], ...data, lastUpdated: new Date().toISOString() }
      saveData()

      if (data.lanes || data.signalType) {
        regenerateTimingForIntersection(id)
      }

      if (data.status === 'fault' && old.status !== 'fault') {
        const notifStore = useNotificationStore()
        notifStore.push('danger', 'signal_fault', `信号灯故障 - ${intersections.value[idx].name}`, `${intersections.value[idx].area} ${intersections.value[idx].name} 信号灯出现故障，请立即派单维修。`, { targetId: id, targetName: intersections.value[idx].name })
      }
    }
  }

  function deleteIntersection(id: string) {
    const item = intersections.value.find(i => i.id === id)
    intersections.value = intersections.value.filter(i => i.id !== id)
    signalTimings.value = signalTimings.value.filter(t => t.intersectionId !== id)
    trafficFlows.value = trafficFlows.value.filter(f => f.intersectionId !== id)
    saveData()

    if (item) {
      const notifStore = useNotificationStore()
      notifStore.push('info', 'system', `删除路口「${item.name}」`, `已从系统中移除该路口及其相关数据`)
    }
  }

  function getIntersectionById(id: string) {
    return intersections.value.find(i => i.id === id)
  }

  function regenerateTimingForIntersection(intersectionId: string, options?: { busPriority?: boolean; emergency?: boolean; specialEvent?: boolean }) {
    const intersection = getIntersectionById(intersectionId)
    if (!intersection) return null
    const recentFlows = trafficFlows.value.filter(f => f.intersectionId === intersectionId).slice(-10)
    const timing = generateSignalTiming(intersection, recentFlows, options)
    const existingIdx = signalTimings.value.findIndex(t => t.intersectionId === intersectionId)
    if (existingIdx !== -1) {
      signalTimings.value[existingIdx] = timing
    } else {
      signalTimings.value.push(timing)
    }
    saveData()
    return timing
  }

  function regenerateAllTimings() {
    intersections.value.forEach(it => regenerateTimingForIntersection(it.id))
  }

  function getTimingByIntersection(id: string) {
    return signalTimings.value.find(t => t.intersectionId === id)
  }

  function simulateTrafficUpdate() {
    const notifStore = useNotificationStore()
    const becameCongestedIds: string[] = []
    const becameFaultIds: string[] = []

    intersections.value.forEach(it => {
      const prevStatus = it.status
      const r = Math.random()
      if (r < 0.12 && it.status !== 'fault') {
        it.status = 'congested'
        it.congestionLevel = Math.ceil(Math.random() * 3) as 1 | 2 | 3
        if (prevStatus !== 'congested') {
          becameCongestedIds.push(it.id)
        }
      } else if (r < 0.35 && it.status === 'congested') {
        it.status = 'normal'
        it.congestionLevel = undefined
      } else if (r < 0.03 && it.status !== 'fault') {
        it.status = 'fault'
        it.congestionLevel = undefined
        becameFaultIds.push(it.id)
      }
      it.lastUpdated = new Date().toISOString()

      const slot = getCurrentTimeSlot()
      const vehicleBase = it.status === 'congested' ? 700 : slot === 'morning_peak' || slot === 'evening_peak' ? 750 : 380
      trafficFlows.value.push({
        intersectionId: it.id,
        timestamp: new Date().toISOString(),
        vehicleCount: Math.floor(Math.random() * 300 + vehicleBase),
        pedestrianCount: Math.floor(Math.random() * 100 + 30),
        averageSpeed: it.status === 'congested' ? Math.floor(Math.random() * 10 + 10) : Math.floor(Math.random() * 15 + 30),
        queueLength: it.status === 'congested' ? Math.floor(Math.random() * 20 + 25) : Math.floor(Math.random() * 10 + 5),
        timeSlot: slot
      })

      if (trafficFlows.value.length > 10000) {
        trafficFlows.value = trafficFlows.value.slice(-8000)
      }
    })

    becameCongestedIds.forEach(id => {
      const it = getIntersectionById(id)
      if (it) {
        regenerateTimingForIntersection(id, { specialEvent: true })
        notifStore.push(
          'warning',
          'signal_timing',
          `交通拥堵预警 - ${it.name}`,
          `拥堵等级 ${it.congestionLevel}，系统已自动重新计算信号配时方案并下发。`,
          { targetId: id, targetName: it.name }
        )
      }
    })

    becameFaultIds.forEach(id => {
      const it = getIntersectionById(id)
      if (it) {
        notifStore.push(
          'danger',
          'signal_fault',
          `信号灯故障 - ${it.name}`,
          `${it.area} ${it.name} 信号灯出现故障，请立即派单维修。`,
          { targetId: id, targetName: it.name }
        )
      }
    })

    saveData()
  }

  function getSlotByHour(hour: number): TrafficFlowData['timeSlot'] {
    if (hour >= 7 && hour <= 9) return 'morning_peak'
    if (hour >= 17 && hour <= 19) return 'evening_peak'
    if (hour >= 22 || hour <= 5) return 'night'
    return 'normal'
  }

  function getCurrentTimeSlot(): TrafficFlowData['timeSlot'] {
    return getSlotByHour(new Date().getHours())
  }

  const normalCount = computed(() => intersections.value.filter(i => i.status === 'normal').length)
  const congestedCount = computed(() => intersections.value.filter(i => i.status === 'congested').length)
  const faultCount = computed(() => intersections.value.filter(i => i.status === 'fault').length)

  return {
    intersections,
    signalTimings,
    trafficFlows,
    loadData,
    saveData,
    addIntersection,
    updateIntersection,
    deleteIntersection,
    getIntersectionById,
    regenerateTimingForIntersection,
    regenerateAllTimings,
    getTimingByIntersection,
    simulateTrafficUpdate,
    getCurrentTimeSlot,
    normalCount,
    congestedCount,
    faultCount
  }
})
