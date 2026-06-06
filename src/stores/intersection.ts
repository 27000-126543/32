import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { Intersection, SignalTiming, TrafficFlowData } from '@/types'
import { readData, writeData } from '@/utils/storage'
import { v4 as uuidv4 } from 'uuid'
import { generateSignalTiming } from '@/algorithms/signalTiming'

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
    intersections.value = await readData('intersections', MOCK_INTERSECTIONS)
    signalTimings.value = await readData('signalTimings', [])
    trafficFlows.value = await readData('trafficFlows', [])
    if (trafficFlows.value.length === 0) {
      seedTrafficFlows()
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
    writeData('trafficFlows', flows)
  }

  async function saveData() {
    await writeData('intersections', intersections.value)
    await writeData('signalTimings', signalTimings.value)
    await writeData('trafficFlows', trafficFlows.value)
  }

  function addIntersection(data: Omit<Intersection, 'id' | 'lastUpdated'>) {
    const item: Intersection = {
      ...data,
      id: uuidv4(),
      lastUpdated: new Date().toISOString()
    }
    intersections.value.push(item)
    saveData()
    return item
  }

  function updateIntersection(id: string, data: Partial<Intersection>) {
    const idx = intersections.value.findIndex(i => i.id === id)
    if (idx !== -1) {
      intersections.value[idx] = { ...intersections.value[idx], ...data, lastUpdated: new Date().toISOString() }
      saveData()
    }
  }

  function deleteIntersection(id: string) {
    intersections.value = intersections.value.filter(i => i.id !== id)
    saveData()
  }

  function getIntersectionById(id: string) {
    return intersections.value.find(i => i.id === id)
  }

  function regenerateTimingForIntersection(intersectionId: string, options?: { busPriority?: boolean; emergency?: boolean; specialEvent?: boolean }) {
    const intersection = getIntersectionById(intersectionId)
    if (!intersection) return null
    const recentFlows = trafficFlows.value.filter(f => f.intersectionId === intersectionId).slice(-5)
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
    intersections.value.forEach(it => {
      const r = Math.random()
      if (r < 0.1 && it.status !== 'fault') {
        it.status = 'congested'
        it.congestionLevel = Math.ceil(Math.random() * 3) as 1 | 2 | 3
      } else if (r < 0.3 && it.status === 'congested') {
        it.status = 'normal'
        it.congestionLevel = undefined
      } else if (r < 0.02) {
        it.status = 'fault'
      }
      it.lastUpdated = new Date().toISOString()

      const slot = getCurrentTimeSlot()
      trafficFlows.value.push({
        intersectionId: it.id,
        timestamp: new Date().toISOString(),
        vehicleCount: Math.floor(Math.random() * 500 + 200),
        pedestrianCount: Math.floor(Math.random() * 100 + 30),
        averageSpeed: Math.floor(Math.random() * 30 + 20),
        queueLength: Math.floor(Math.random() * 20 + 5),
        timeSlot: slot
      })
    })
    saveData()
  }

  function getCurrentTimeSlot(): TrafficFlowData['timeSlot'] {
    const hour = new Date().getHours()
    if (hour >= 7 && hour <= 9) return 'morning_peak'
    if (hour >= 17 && hour <= 19) return 'evening_peak'
    if (hour >= 22 || hour <= 5) return 'night'
    return 'normal'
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
