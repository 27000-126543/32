<template>
  <div class="page-container map-container">
    <div class="map-toolbar">
      <div class="toolbar-left">
        <el-button-group>
          <el-button :type="viewMode === 'all' ? 'primary' : ''" @click="viewMode = 'all'">全部</el-button>
          <el-button :type="viewMode === 'congestion' ? 'primary' : ''" @click="viewMode = 'congestion'">拥堵热力</el-button>
          <el-button :type="viewMode === 'buses' ? 'primary' : ''" @click="viewMode = 'buses'">公交实时</el-button>
          <el-button :type="viewMode === 'signals' ? 'primary' : ''" @click="viewMode = 'signals'">信号灯状态</el-button>
        </el-button-group>
        <el-select v-model="selectedRouteFilter" placeholder="选择线路" clearable style="width: 200px; margin-left: 16px;">
          <el-option v-for="r in busStore.routes" :key="r.id" :label="r.routeNumber + ' ' + r.routeName" :value="r.id" />
        </el-select>
      </div>
      <div class="toolbar-right">
        <el-tag effect="dark" type="success" class="legend-tag">
          <span class="dot dot-green"></span>正常
        </el-tag>
        <el-tag effect="dark" type="warning" class="legend-tag">
          <span class="dot dot-yellow"></span>拥堵
        </el-tag>
        <el-tag effect="dark" type="danger" class="legend-tag">
          <span class="dot dot-red"></span>故障
        </el-tag>
        <el-divider direction="vertical" />
        <span class="update-tip">最后更新: {{ lastUpdate }}</span>
        <el-button size="small" type="primary" @click="refreshMap">
          <el-icon><Refresh /></el-icon>刷新
        </el-button>
      </div>
    </div>

    <div ref="mapRef" class="map-wrapper"></div>

    <div class="side-panel">
      <el-card class="panel-card" shadow="hover">
        <template #header>
          <div class="panel-title">
            <el-icon><DataLine /></el-icon>
            实时数据
          </div>
        </template>
        <div class="panel-stats">
          <div class="stat-item">
            <div class="stat-num metric-number">{{ intersectionStore.intersections.length }}</div>
            <div class="stat-lbl">监控路口</div>
          </div>
          <div class="stat-item">
            <div class="stat-num metric-number status-normal">{{ intersectionStore.normalCount }}</div>
            <div class="stat-lbl">正常通行</div>
          </div>
          <div class="stat-item">
            <div class="stat-num metric-number status-congested">{{ intersectionStore.congestedCount }}</div>
            <div class="stat-lbl">拥堵路口</div>
          </div>
          <div class="stat-item">
            <div class="stat-num metric-number status-fault">{{ intersectionStore.faultCount }}</div>
            <div class="stat-lbl">信号灯故障</div>
          </div>
          <div class="stat-item">
            <div class="stat-num metric-number" style="color: #409eff;">{{ runningBusesFiltered.length }}</div>
            <div class="stat-lbl">运行公交</div>
          </div>
          <div class="stat-item">
            <div class="stat-num metric-number" :class="busStore.delayedBuses.length > 0 ? 'status-fault' : 'status-normal'">
              {{ busStore.delayedBuses.length }}
            </div>
            <div class="stat-lbl">晚点车辆</div>
          </div>
        </div>
      </el-card>

      <el-card class="panel-card" shadow="hover">
        <template #header>
          <div class="panel-title">
            <el-icon><Warning /></el-icon>
            预警事件
          </div>
        </template>
        <div class="alert-scroll">
          <div v-if="alerts.length === 0" class="empty-alert">
            <el-empty description="暂无预警" :image-size="60" />
          </div>
          <div v-for="alert in alerts" :key="alert.id" class="alert-item" :class="`alert-${alert.level}`">
            <el-icon><WarningFilled /></el-icon>
            <div class="alert-info">
              <div class="alert-title">{{ alert.title }}</div>
              <div class="alert-time">{{ alert.time }}</div>
            </div>
          </div>
        </div>
      </el-card>

      <el-card class="panel-card" shadow="hover">
        <template #header>
          <div class="panel-title">
            <el-icon><Van /></el-icon>
            运行公交
          </div>
        </template>
        <div class="bus-scroll">
          <div
            v-for="bus in runningBusesFiltered"
            :key="bus.id"
            class="bus-item"
            @click="focusBus(bus)"
          >
            <div class="bus-badge" :style="{ background: getRoute(bus.routeId)?.color || '#409eff' }">
              {{ getRoute(bus.routeId)?.routeNumber || '?' }}
            </div>
            <div class="bus-info">
              <div class="bus-plate">{{ bus.plateNumber }}</div>
              <div class="bus-pos">{{ bus.lastStation || '-' }} → {{ bus.nextStation || '-' }}</div>
            </div>
            <div class="bus-delay" :class="(bus.delayMinutes || 0) > 5 ? 'status-fault' : (bus.delayMinutes || 0) > 2 ? 'status-congested' : 'status-normal'">
              {{ (bus.delayMinutes || 0) > 0 ? '+' : '' }}{{ bus.delayMinutes || 0 }}分
            </div>
          </div>
        </div>
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import L from 'leaflet'
import { useIntersectionStore } from '@/stores/intersection'
import { useBusStore } from '@/stores/bus'
import type { Bus, Intersection } from '@/types'
import { ElMessage } from 'element-plus'
import dayjs from 'dayjs'
import { DataLine, Warning, WarningFilled, Van, Refresh } from '@element-plus/icons-vue'

const intersectionStore = useIntersectionStore()
const busStore = useBusStore()

const mapRef = ref<HTMLElement>()
const viewMode = ref<'all' | 'congestion' | 'buses' | 'signals'>('all')
const selectedRouteFilter = ref('')
const lastUpdate = ref(dayjs().format('HH:mm:ss'))

let map: L.Map | null = null
let heatLayer: L.HeatLayer | null = null
let intersectionMarkers: L.Marker[] = []
let busMarkers: L.Marker[] = []

interface MapAlert {
  id: string
  level: 'warning' | 'danger'
  title: string
  time: string
}

const alerts = computed<MapAlert[]>(() => {
  const list: MapAlert[] = []
  intersectionStore.intersections.filter(i => i.status === 'fault').forEach(it => {
    list.push({
      id: `f-${it.id}`,
      level: 'danger',
      title: `${it.name} 信号灯故障`,
      time: dayjs(it.lastUpdated).format('HH:mm:ss')
    })
  })
  intersectionStore.intersections.filter(i => i.status === 'congested').forEach(it => {
    list.push({
      id: `c-${it.id}`,
      level: 'warning',
      title: `${it.name} 拥堵等级 ${it.congestionLevel}`,
      time: dayjs(it.lastUpdated).format('HH:mm:ss')
    })
  })
  busStore.delayedBuses.forEach(b => {
    list.push({
      id: `b-${b.id}`,
      level: 'warning',
      title: `${b.plateNumber} 晚点 ${b.delayMinutes} 分钟`,
      time: dayjs().format('HH:mm:ss')
    })
  })
  return list.slice(0, 10)
})

const runningBusesFiltered = computed(() => {
  const running = busStore.runningBuses
  if (selectedRouteFilter.value) {
    return running.filter(b => b.routeId === selectedRouteFilter.value)
  }
  return running
})

function getRoute(id: string) {
  return busStore.routes.find(r => r.id === id)
}

function createIntersectionIcon(it: Intersection): L.DivIcon {
  const statusColor = it.status === 'fault' ? '#f56c6c' : it.status === 'congested' ? '#e6a23c' : '#67c23a'
  const size = it.lanes > 10 ? 38 : it.lanes > 6 ? 32 : 26
  return L.divIcon({
    className: 'intersection-marker',
    html: `<div style="
      width: ${size}px; height: ${size}px;
      background: ${statusColor};
      border: 3px solid #fff;
      border-radius: 50%;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
      display: flex; align-items: center; justify-content: center;
      color: #fff; font-size: 11px; font-weight: 600;
      ${it.status === 'fault' ? 'animation: pulse 1.5s infinite;' : ''}
    ">
      ${it.status === 'fault' ? '!' : it.status === 'congested' ? (it.congestionLevel || 'C') : '✓'}
    </div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  })
}

function createBusIcon(bus: Bus): L.DivIcon {
  const route = getRoute(bus.routeId)
  const color = route?.color || '#409eff'
  const delayed = (bus.delayMinutes || 0) > 5
  return L.divIcon({
    className: 'bus-marker',
    html: `<div style="
      background: ${color};
      padding: 3px 8px;
      border-radius: 12px;
      color: #fff;
      font-size: 11px;
      font-weight: 600;
      border: 2px solid #fff;
      box-shadow: 0 2px 6px rgba(0,0,0,0.3);
      white-space: nowrap;
      ${delayed ? 'animation: pulse 1s infinite;' : ''}
    ">
      🚌 ${route?.routeNumber || '?'}
    </div>`,
    iconSize: [60, 26],
    iconAnchor: [30, 13]
  })
}

function initMap() {
  if (!mapRef.value) return

  map = L.map(mapRef.value, {
    center: [39.92, 116.40],
    zoom: 12,
    zoomControl: true
  })

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap',
    maxZoom: 19
  }).addTo(map)

  renderLayers()

  map.on('click', () => {
    // clear focus
  })
}

function renderLayers() {
  clearLayers()
  if (!map) return

  const showIntersections = viewMode.value === 'all' || viewMode.value === 'congestion' || viewMode.value === 'signals'
  const showBuses = viewMode.value === 'all' || viewMode.value === 'buses'

  if (showIntersections) {
    intersectionStore.intersections.forEach(it => {
      const marker = L.marker([it.latitude, it.longitude], { icon: createIntersectionIcon(it) })
      marker.bindPopup(`
        <div style="min-width: 180px;">
          <div style="font-weight: 600; font-size: 14px; margin-bottom: 6px;">${it.name}</div>
          <div style="font-size: 12px; color: #606266;">
            <div>区域: ${it.area}</div>
            <div>车道: ${it.lanes}</div>
            <div>类型: ${it.signalType}</div>
            <div>状态: ${it.status === 'fault' ? '<span style="color:#f56c6c;">故障</span>' : it.status === 'congested' ? '<span style="color:#e6a23c;">拥堵</span>' : '<span style="color:#67c23a;">正常</span>'}</div>
          </div>
        </div>
      `)
      marker.addTo(map!)
      intersectionMarkers.push(marker)
    })

    if (viewMode.value === 'all' || viewMode.value === 'congestion') {
      const heatData: [number, number, number][] = intersectionStore.intersections.map(it => {
        let intensity = 0.2
        if (it.status === 'congested') intensity = 0.5 + (it.congestionLevel || 1) * 0.15
        if (it.status === 'fault') intensity = 0.9
        return [it.latitude, it.longitude, intensity]
      })

      // Simplified heat using circleMarkers
      heatData.forEach(([lat, lng, intensity]) => {
        const m = L.circleMarker([lat, lng], {
          radius: 30 + intensity * 40,
          color: intensity > 0.6 ? '#f56c6c' : intensity > 0.3 ? '#e6a23c' : '#67c23a',
          fillColor: intensity > 0.6 ? '#f56c6c' : intensity > 0.3 ? '#e6a23c' : '#67c23a',
          fillOpacity: 0.15 + intensity * 0.2,
          weight: 0
        })
        m.addTo(map!)
        intersectionMarkers.push(m as unknown as L.Marker)
      })
    }
  }

  if (showBuses) {
    const buses = selectedRouteFilter.value
      ? busStore.runningBuses.filter(b => b.routeId === selectedRouteFilter.value)
      : busStore.runningBuses

    buses.forEach(bus => {
      if (!bus.currentLatitude || !bus.currentLongitude) return
      const marker = L.marker([bus.currentLatitude, bus.currentLongitude], { icon: createBusIcon(bus) })
      const route = getRoute(bus.routeId)
      marker.bindPopup(`
        <div style="min-width: 200px;">
          <div style="font-weight: 600; font-size: 14px; margin-bottom: 6px;">
            <span style="color:${route?.color};">${route?.routeNumber}</span> ${bus.plateNumber}
          </div>
          <div style="font-size: 12px; color: #606266;">
            <div>车型: ${bus.vehicleModel}</div>
            <div>位置: ${bus.lastStation || '-'} → ${bus.nextStation || '-'}</div>
            <div>电量: ${bus.batteryLevel}% (${bus.currentRange}km)</div>
            <div>晚点: <span style="color:${(bus.delayMinutes || 0) > 5 ? '#f56c6c' : '#67c23a'};">${bus.delayMinutes || 0} 分钟</span></div>
          </div>
        </div>
      `)
      marker.addTo(map!)
      busMarkers.push(marker)
    })
  }
}

function clearLayers() {
  intersectionMarkers.forEach(m => m.remove())
  busMarkers.forEach(m => m.remove())
  intersectionMarkers = []
  busMarkers = []
}

function refreshMap() {
  renderLayers()
  lastUpdate.value = dayjs().format('HH:mm:ss')
  ElMessage.success('地图已刷新')
}

function focusBus(bus: Bus) {
  if (!map || !bus.currentLatitude || !bus.currentLongitude) return
  map.flyTo([bus.currentLatitude, bus.currentLongitude], 15, { duration: 0.8 })
}

watch([viewMode, selectedRouteFilter], () => {
  renderLayers()
})

watch(() => [intersectionStore.intersections, busStore.buses], () => {
  nextTick(() => {
    renderLayers()
    lastUpdate.value = dayjs().format('HH:mm:ss')
  })
}, { deep: true })

onMounted(async () => {
  await nextTick()
  initMap()

  const style = document.createElement('style')
  style.textContent = `
    @keyframes pulse {
      0%, 100% { box-shadow: 0 2px 8px rgba(0,0,0,0.3), 0 0 0 0 rgba(245,108,108,0.7); }
      50% { box-shadow: 0 2px 8px rgba(0,0,0,0.3), 0 0 0 10px rgba(245,108,108,0); }
    }
    .intersection-marker, .bus-marker { background: none; border: none; }
    .leaflet-popup-content { margin: 10px 14px; }
  `
  document.head.appendChild(style)
})
</script>

<style scoped lang="scss">
.map-container {
  padding: 0;
  position: relative;
  height: 100%;
}

.map-toolbar {
  position: absolute;
  top: 20px;
  left: 20px;
  right: 340px;
  z-index: 500;
  background: #fff;
  border-radius: 8px;
  padding: 10px 16px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
  display: flex;
  justify-content: space-between;
  align-items: center;

  .toolbar-left, .toolbar-right {
    display: flex;
    align-items: center;
  }

  .legend-tag {
    margin-right: 8px;

    .dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      margin-right: 4px;
      vertical-align: middle;

      &.dot-green { background: #67c23a; }
      &.dot-yellow { background: #e6a23c; }
      &.dot-red { background: #f56c6c; }
    }
  }

  .update-tip {
    font-size: 12px;
    color: #909399;
    margin-right: 12px;
  }
}

.map-wrapper {
  width: 100%;
  height: 100%;
  min-height: 600px;
}

.side-panel {
  position: absolute;
  top: 20px;
  right: 20px;
  width: 300px;
  z-index: 500;
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: calc(100% - 40px);
  overflow-y: auto;

  .panel-card {
    :deep(.el-card__body) {
      padding: 12px;
    }
  }

  .panel-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
    font-size: 14px;
  }

  .panel-stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;

    .stat-item {
      text-align: center;
      padding: 8px 4px;
      background: #f5f7fa;
      border-radius: 6px;

      .stat-num {
        font-size: 20px;
        font-weight: 700;
        color: #303133;
      }
      .stat-lbl {
        font-size: 11px;
        color: #909399;
        margin-top: 2px;
      }
    }
  }

  .alert-scroll, .bus-scroll {
    max-height: 220px;
    overflow-y: auto;
  }

  .empty-alert {
    padding: 10px 0;
  }

  .alert-item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px;
    border-radius: 4px;
    margin-bottom: 6px;

    &.alert-danger {
      background: #fef0f0;
      border-left: 3px solid #f56c6c;
      .el-icon { color: #f56c6c; }
    }
    &.alert-warning {
      background: #fdf6ec;
      border-left: 3px solid #e6a23c;
      .el-icon { color: #e6a23c; }
    }

    .alert-info {
      flex: 1;
      .alert-title {
        font-size: 12px;
        font-weight: 500;
        color: #303133;
      }
      .alert-time {
        font-size: 11px;
        color: #909399;
        margin-top: 2px;
      }
    }
  }

  .bus-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px;
    border-radius: 6px;
    cursor: pointer;
    margin-bottom: 4px;
    transition: background 0.2s;

    &:hover {
      background: #ecf5ff;
    }

    .bus-badge {
      width: 40px;
      height: 26px;
      border-radius: 4px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-weight: 600;
      font-size: 12px;
      flex-shrink: 0;
    }

    .bus-info {
      flex: 1;
      min-width: 0;
      .bus-plate {
        font-size: 12px;
        font-weight: 600;
        color: #303133;
      }
      .bus-pos {
        font-size: 11px;
        color: #909399;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    }

    .bus-delay {
      font-size: 12px;
      font-weight: 600;
      flex-shrink: 0;
    }
  }
}

.metric-number {
  font-family: 'SF Mono', Consolas, Monaco, monospace;
}
</style>
