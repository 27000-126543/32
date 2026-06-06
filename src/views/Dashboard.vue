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
          <span v-if="busStore.delayedBuses.length > 0" class="status-fault">
            晚点超5分钟: {{ busStore.delayedBuses.length }} 辆
          </span>
          <span v-else class="status-normal">全部准点</span>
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
          <span v-if="busStore.pendingApprovals.length > 0" class="status-congested" style="margin-left: 0;">
            调班申请待批: {{ busStore.pendingApprovals.length }}
          </span>
          <span v-else>信号灯故障需优先处理</span>
        </div>
      </el-card>
    </div>

    <el-row :gutter="20" class="charts-row">
      <el-col :span="14">
        <el-card class="chart-card">
          <template #header>
            <div class="card-header">
              <span>24小时车流量趋势</span>
              <el-tag type="info" size="small">实时数据 - {{ lastFlowCount }} 条记录</el-tag>
            </div>
          </template>
          <div ref="flowChartRef" class="chart-container"></div>
        </el-card>
      </el-col>
      <el-col :span="10">
        <el-card class="chart-card">
          <template #header>
            <div class="card-header">
              <span>路口状态分布（实时）</span>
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
              <span><el-icon><WarningFilled /></el-icon> 系统通知与预警</span>
              <el-button size="small" text @click="markAllRead">全部标记已读</el-button>
            </div>
          </template>
          <div v-if="notificationStore.getRecent(10).length === 0" class="empty">
            <el-empty description="暂无通知" :image-size="80" />
          </div>
          <div v-else class="alert-list">
            <div
              v-for="alert in notificationStore.getRecent(10)"
              :key="alert.id"
              class="alert-item"
              :class="[`alert-${alert.level}`, { unread: !alert.read }]"
            >
              <el-icon class="alert-icon">
                <component :is="getAlertIcon(alert)" />
              </el-icon>
              <div class="alert-content">
                <div class="alert-title">
                  <el-tag size="small" :type="getCategoryTag(alert.category)" effect="plain">
                    {{ getCategoryLabel(alert.category) }}
                  </el-tag>
                  <span class="title-text">{{ alert.title }}</span>
                </div>
                <div class="alert-desc">{{ alert.description }}</div>
                <div class="alert-time">{{ formatTime(alert.timestamp) }}</div>
              </div>
              <el-button size="small" type="primary" link @click="handleAlert(alert)">查看</el-button>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>公交线路运行状态（实时）</span>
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
            <el-table-column label="状态" width="90" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.avgDelay > 5" type="danger" size="small">晚点</el-tag>
                <el-tag v-else-if="row.avgDelay > 2" type="warning" size="small">预警</el-tag>
                <el-tag v-else type="success" size="small">正常</el-tag>
              </template>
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
import { useNotificationStore, type SystemNotification, type SystemNotificationCategory } from '@/stores/notification'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Connection, Van, PieChart, Tools, WarningFilled, Warning, Timer, CircleCheckFilled } from '@element-plus/icons-vue'

const intersectionStore = useIntersectionStore()
const busStore = useBusStore()
const notificationStore = useNotificationStore()
const router = useRouter()

const flowChartRef = ref<HTMLElement>()
const statusChartRef = ref<HTMLElement>()
let flowChart: echarts.ECharts | null = null
let statusChart: echarts.ECharts | null = null

const lastFlowCount = computed(() => intersectionStore.trafficFlows.length)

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

  const peakAreas = avg.map((v, i) => (i >= 7 && i <= 9) || (i >= 17 && i <= 19) ? v : null)

  flowChart.setOption({
    tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
    grid: { left: 45, right: 20, top: 30, bottom: 35 },
    legend: { data: ['平均车流量', '高峰时段'], top: 0 },
    xAxis: { type: 'category', data: hours, axisLabel: { fontSize: 11 } },
    yAxis: { type: 'value', name: '车次/小时', axisLabel: { fontSize: 11 } },
    series: [
      {
        name: '平均车流量',
        type: 'line',
        smooth: true,
        data: avg,
        areaStyle: {
          opacity: 0.3,
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#409eff' },
            { offset: 1, color: '#409eff20' }
          ])
        },
        lineStyle: { color: '#409eff', width: 2 },
        itemStyle: { color: '#409eff' }
      },
      {
        name: '高峰时段',
        type: 'line',
        smooth: true,
        data: peakAreas,
        lineStyle: { color: '#e6a23c', width: 3, type: 'dashed' },
        itemStyle: { color: '#e6a23c' },
        symbolSize: 8
      }
    ]
  })
}

function updateStatusChart() {
  if (!statusChart) return
  statusChart.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c}个 ({d}%)' },
    legend: { bottom: 0, orient: 'horizontal' },
    series: [{
      type: 'pie',
      radius: ['45%', '72%'],
      center: ['50%', '45%'],
      avoidLabelOverlap: true,
      label: { show: true, formatter: '{b}\n{c}个', fontSize: 12 },
      labelLine: { length: 8, length2: 6 },
      data: [
        { value: intersectionStore.normalCount, name: '正常', itemStyle: { color: '#67c23a' } },
        { value: intersectionStore.congestedCount, name: '拥堵', itemStyle: { color: '#e6a23c' } },
        { value: intersectionStore.faultCount, name: '故障', itemStyle: { color: '#f56c6c' } }
      ]
    }]
  })
}

function getAlertIcon(alert: SystemNotification) {
  switch (alert.category) {
    case 'signal_timing': return Timer
    case 'bus_delay': return Warning
    case 'congestion': return Warning
    case 'signal_fault': return WarningFilled
    case 'schedule': return CircleCheckFilled
    default: return CircleCheckFilled
  }
}

function getCategoryLabel(cat: SystemNotificationCategory): string {
  return {
    signal_timing: '信号配时',
    bus_delay: '公交晚点',
    congestion: '交通拥堵',
    signal_fault: '信号故障',
    schedule: '调度排班',
    system: '系统'
  }[cat] || cat
}

function getCategoryTag(cat: SystemNotificationCategory): 'danger' | 'warning' | 'success' | 'info' {
  return {
    signal_timing: 'warning',
    bus_delay: 'warning',
    congestion: 'warning',
    signal_fault: 'danger',
    schedule: 'success',
    system: 'info'
  }[cat] || 'info'
}

function handleAlert(alert: SystemNotification) {
  if (alert.category === 'signal_fault') {
    router.push('/workorders')
  } else if (alert.category === 'signal_timing' || alert.category === 'congestion') {
    router.push('/signal-timing')
  } else if (alert.category === 'bus_delay' || alert.category === 'schedule') {
    router.push('/scheduling')
  } else {
    router.push('/map')
  }
  ElMessage.info(`已跳转到: ${alert.title}`)
}

function markAllRead() {
  notificationStore.markAllRead()
  ElMessage.success('已标记全部已读')
}

function formatTime(t: string) {
  return dayjs(t).format('MM-DD HH:mm:ss')
}

onMounted(async () => {
  await nextTick()
  initCharts()
  window.addEventListener('resize', () => {
    flowChart?.resize()
    statusChart?.resize()
  })
})

watch(
  () => [intersectionStore.intersections, intersectionStore.trafficFlows, busStore.buses, notificationStore.notifications],
  () => {
    updateFlowChart()
    updateStatusChart()
  },
  { deep: true }
)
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
        max-height: 380px;
        overflow-y: auto;
      }
      .alert-item {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 12px;
        border-radius: 6px;
        margin-bottom: 8px;
        position: relative;
        transition: all 0.2s;

        &.unread::before {
          content: '';
          position: absolute;
          left: 0;
          top: 12px;
          bottom: 12px;
          width: 3px;
          background: #409eff;
          border-radius: 2px;
        }

        &.alert-danger {
          background: #fef0f0;
          .alert-icon { color: #f56c6c; }
        }
        &.alert-warning {
          background: #fdf6ec;
          .alert-icon { color: #e6a23c; }
        }
        &.alert-success {
          background: #f0f9eb;
          .alert-icon { color: #67c23a; }
        }
        &.alert-info {
          background: #ecf5ff;
          .alert-icon { color: #409eff; }
        }

        .alert-icon {
          font-size: 22px;
          margin-top: 2px;
          flex-shrink: 0;
        }

        .alert-content {
          flex: 1;
          min-width: 0;
          .alert-title {
            display: flex;
            align-items: center;
            gap: 6px;
            font-weight: 600;
            font-size: 14px;
            color: #303133;
            margin-bottom: 4px;

            .title-text {
              flex: 1;
              white-space: nowrap;
              overflow: hidden;
              text-overflow: ellipsis;
            }
          }
          .alert-desc {
            font-size: 12px;
            color: #606266;
            line-height: 1.6;
          }
          .alert-time {
            font-size: 11px;
            color: #909399;
            margin-top: 4px;
            font-family: monospace;
          }
        }
      }

      .empty {
        padding: 20px 0;
      }
    }
  }
}

.metric-number {
  font-family: 'SF Mono', Consolas, Monaco, monospace;
}
</style>
