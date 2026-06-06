<template>
  <div class="page-container dashboard">
    <div class="stats-row">
      <el-card class="stat-card" shadow="hover">
        <div class="stat-header">
          <el-icon :size="28" color="#409eff"><Connection /></el-icon>
          <span class="stat-label">总路口数</span>
        </div>
        <div class="stat-value metric-number">{{ intersectionStore.intersections.length }}</div>
        <div class="stat-sub">
          <span class="status-normal">正常 {{ intersectionStore.normalCount }}</span>
          <span class="status-congested" style="margin-left: 12px;">拥堵 {{ intersectionStore.congestedCount }}</span>
          <span class="status-fault" style="margin-left: 12px;">故障 {{ intersectionStore.faultCount }}</span>
        </div>
      </el-card>

      <el-card class="stat-card" shadow="hover">
        <div class="stat-header">
          <el-icon :size="28" color="#67c23a"><Van /></el-icon>
          <span class="stat-label">运行车辆</span>
        </div>
        <div class="stat-value metric-number" style="color: #67c23a;">{{ busStore.runningBuses.length }}/{{ busStore.buses.length }}</div>
        <div class="stat-sub">
          <span class="status-fault" v-if="busStore.delayedBuses.length > 0">
            晚点超5分钟: {{ busStore.delayedBuses.length }} 辆
          </span>
        </div>
      </el-card>

      <el-card class="stat-card" shadow="hover">
        <div class="stat-header">
          <el-icon :size="28" color="#e6a23c"><PieChart /></el-icon>
          <span class="stat-label">公交准点率</span>
        </div>
        <div class="stat-value metric-number" style="color: #e6a23c;">{{ busStore.onTimeRate }}%</div>
        <div class="stat-sub">
          <el-progress :percentage="busStore.onTimeRate" :stroke-width="6" :show-text="false" />
        </div>
      </el-card>

      <el-card class="stat-card" shadow="hover">
        <div class="stat-header">
          <el-icon :size="28" color="#f56c6c"><Tools /></el-icon>
          <span class="stat-label">待处理工单</span>
        </div>
        <div class="stat-value metric-number" style="color: #f56c6c;">{{ busStore.pendingOrders.length }}</div>
        <div class="stat-sub">
          <span>信号灯故障需优先处理</span>
        </div>
      </el-card>
    </div>

    <el-row :gutter="20" class="charts-row">
      <el-col :span="14">
        <el-card class="chart-card">
          <template #header>
            <div class="card-header">
              <span>24小时车流量趋势</span>
              <el-tag type="info" size="small">实时</el-tag>
            </div>
          </template>
          <div ref="flowChartRef" class="chart-container"></div>
        </el-card>
      </el-col>
      <el-col :span="10">
        <el-card class="chart-card">
          <template #header>
            <div class="card-header">
              <span>路口状态分布</span>
            </div>
          </template>
          <div ref="statusChartRef" class="chart-container"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" class="bottom-row">
      <el-col :span="12">
        <el-card class="alert-card">
          <template #header>
            <div class="card-header">
              <span><el-icon><WarningFilled /></el-icon> 实时预警</span>
            </div>
          </template>
          <div v-if="alerts.length === 0" class="empty">
            <el-empty description="暂无预警信息" :image-size="80" />
          </div>
          <div v-else class="alert-list">
            <div v-for="alert in alerts" :key="alert.id" class="alert-item" :class="`alert-${alert.level}`">
              <el-icon><component :is="alert.icon" /></el-icon>
              <div class="alert-content">
                <div class="alert-title">{{ alert.title }}</div>
                <div class="alert-desc">{{ alert.description }}</div>
                <div class="alert-time">{{ alert.time }}</div>
              </div>
              <el-button size="small" type="primary" link @click="handleAlert(alert)">处理</el-button>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>公交线路运行状态</span>
            </div>
          </template>
          <el-table :data="routeStatus" size="small" stripe>
            <el-table-column prop="routeNumber" label="线路" width="80" />
            <el-table-column prop="routeName" label="名称" show-overflow-tooltip />
            <el-table-column label="运行中" width="80" align="center">
              <template #default="{ row }">
                <span class="status-normal">{{ row.runningCount }}</span>
              </template>
            </el-table-column>
            <el-table-column label="平均晚点(分)" width="110" align="center">
              <template #default="{ row }">
                <span :class="row.avgDelay > 5 ? 'status-fault' : row.avgDelay > 2 ? 'status-congested' : 'status-normal'">
                  {{ row.avgDelay.toFixed(1) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="发车间隔(分)" width="110" align="center">
              <template #default="{ row }">{{ row.interval }}</template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import * as echarts from 'echarts'
import dayjs from 'dayjs'
import { useIntersectionStore } from '@/stores/intersection'
import { useBusStore } from '@/stores/bus'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Connection, Van, PieChart, Tools, WarningFilled } from '@element-plus/icons-vue'

const intersectionStore = useIntersectionStore()
const busStore = useBusStore()
const router = useRouter()

const flowChartRef = ref<HTMLElement>()
const statusChartRef = ref<HTMLElement>()
let flowChart: echarts.ECharts | null = null
let statusChart: echarts.ECharts | null = null

interface Alert {
  id: string
  level: 'warning' | 'danger' | 'info'
  icon: string
  title: string
  description: string
  time: string
  target?: string
  route?: string
}

const alerts = computed<Alert[]>(() => {
  const list: Alert[] = []
  const now = dayjs()

  intersectionStore.intersections.filter(i => i.status === 'fault').forEach(it => {
    list.push({
      id: `f-${it.id}`,
      level: 'danger',
      icon: 'WarningFilled',
      title: `信号灯故障 - ${it.name}`,
      description: `${it.area} ${it.name} 信号灯出现故障，请立即派单维修。`,
      time: now.format('HH:mm:ss'),
      target: it.id
    })
  })

  intersectionStore.intersections.filter(i => i.status === 'congested').forEach(it => {
    list.push({
      id: `c-${it.id}`,
      level: 'warning',
      icon: 'Warning',
      title: `交通拥堵预警 - ${it.name}`,
      description: `拥堵等级 ${it.congestionLevel}，系统已自动重新计算信号配时方案。`,
      time: now.format('HH:mm:ss'),
      target: it.id
    })
  })

  busStore.delayedBuses.forEach(bus => {
    const route = busStore.routes.find(r => r.id === bus.routeId)
    list.push({
      id: `b-${bus.id}`,
      level: 'warning',
      icon: 'Timer',
      title: `公交晚点 - ${bus.plateNumber}`,
      description: `${route?.routeNumber || ''} ${route?.routeName || ''} 晚点 ${bus.delayMinutes} 分钟，已调整后续发车间隔。`,
      time: now.format('HH:mm:ss'),
      route: bus.routeId
    })
  })

  return list.slice(0, 6)
})

const routeStatus = computed(() => {
  return busStore.routes.map(route => {
    const buses = busStore.buses.filter(b => b.routeId === route.id)
    const runningBuses = buses.filter(b => b.status === 'running')
    const delays = runningBuses.map(b => Math.max(0, b.delayMinutes || 0))
    return {
      routeNumber: route.routeNumber,
      routeName: route.routeName,
      runningCount: runningBuses.length,
      avgDelay: delays.length > 0 ? delays.reduce((a, b) => a + b, 0) / delays.length : 0,
      interval: route.baseInterval
    }
  })
})

function initCharts() {
  if (flowChartRef.value) {
    flowChart = echarts.init(flowChartRef.value)
    updateFlowChart()
  }
  if (statusChartRef.value) {
    statusChart = echarts.init(statusChartRef.value)
    updateStatusChart()
  }
}

function updateFlowChart() {
  if (!flowChart) return
  const hours = Array.from({ length: 24 }, (_, i) => `${i}:00`)
  const byHour: Record<string, number[]> = {}
  hours.forEach(h => byHour[h] = [])

  intersectionStore.trafficFlows.forEach(f => {
    const h = new Date(f.timestamp).getHours()
    byHour[`${h}:00`]?.push(f.vehicleCount)
  })

  const avg = hours.map(h => {
    const arr = byHour[h] || []
    return arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0
  })

  flowChart.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 40, right: 20, top: 20, bottom: 30 },
    xAxis: { type: 'category', data: hours, axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value', name: '车次', axisLabel: { fontSize: 11 } },
    series: [{
      name: '平均车流量',
      type: 'line',
      smooth: true,
      data: avg,
      areaStyle: { opacity: 0.3, color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: '#409eff' },
        { offset: 1, color: '#409eff20' }
      ])},
      lineStyle: { color: '#409eff', width: 2 },
      itemStyle: { color: '#409eff' }
    }]
  })
}

function updateStatusChart() {
  if (!statusChart) return
  statusChart.setOption({
    tooltip: { trigger: 'item' },
    legend: { bottom: 0 },
    series: [{
      type: 'pie',
      radius: ['45%', '70%'],
      center: ['50%', '45%'],
      avoidLabelOverlap: true,
      label: { show: true, formatter: '{b}\n{c}个' },
      data: [
        { value: intersectionStore.normalCount, name: '正常', itemStyle: { color: '#67c23a' } },
        { value: intersectionStore.congestedCount, name: '拥堵', itemStyle: { color: '#e6a23c' } },
        { value: intersectionStore.faultCount, name: '故障', itemStyle: { color: '#f56c6c' } }
      ]
    }]
  })
}

function handleAlert(alert: Alert) {
  if (alert.level === 'danger') {
    router.push('/workorders')
  } else if (alert.target) {
    router.push('/signal-timing')
  } else {
    router.push('/scheduling')
  }
  ElMessage.info('已跳转到相关处理页面')
}

onMounted(async () => {
  await nextTick()
  initCharts()
  window.addEventListener('resize', () => {
    flowChart?.resize()
    statusChart?.resize()
  })
})

watch(() => [intersectionStore.intersections, intersectionStore.trafficFlows], () => {
  updateFlowChart()
  updateStatusChart()
}, { deep: true })
</script>

<style scoped lang="scss">
.dashboard {
  .stats-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 20px;
    margin-bottom: 20px;
  }

  .stat-card {
    .stat-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
    .stat-value {
      font-size: 32px;
      font-weight: 700;
      color: #409eff;
      line-height: 1.2;
    }
    .stat-sub {
      margin-top: 8px;
      font-size: 13px;
      color: #909399;
    }
    .el-progress {
      margin-top: 6px;
    }
  }

  .charts-row {
    margin-bottom: 20px;
  }

  .chart-card {
    .chart-container {
      height: 300px;
      width: 100%;
    }
  }

  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-weight: 600;
  }

  .bottom-row {
    .alert-card {
      .alert-list {
        max-height: 320px;
        overflow-y: auto;
      }
      .alert-item {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 12px;
        border-radius: 6px;
        margin-bottom: 8px;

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
        &.alert-info {
          background: #ecf5ff;
          border-left: 3px solid #409eff;
          .el-icon { color: #409eff; }
        }

        .el-icon {
          font-size: 20px;
          margin-top: 2px;
        }

        .alert-content {
          flex: 1;
          .alert-title {
            font-weight: 600;
            font-size: 14px;
            color: #303133;
            margin-bottom: 2px;
          }
          .alert-desc {
            font-size: 12px;
            color: #606266;
            line-height: 1.5;
          }
          .alert-time {
            font-size: 11px;
            color: #909399;
            margin-top: 4px;
          }
        }
      }

      .empty {
        padding: 20px 0;
      }
    }
  }
}
</style>
