<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-title">信号配时管理</div>
      <div class="header-actions">
        <el-button type="primary" @click="regenerateAll">
          <el-icon><Refresh /></el-icon>
          一键重新计算所有配时
        </el-button>
      </div>
    </div>

    <el-row :gutter="20">
      <el-col :span="10">
        <el-card>
          <template #header>
            <span class="card-title">路口列表 - 点击查看配时方案</span>
          </template>
          <div class="intersection-list">
            <div
              v-for="it in store.intersections"
              :key="it.id"
              class="intersection-item"
              :class="{ active: selectedId === it.id }"
              @click="selectIntersection(it)"
            >
              <div class="left">
                <el-icon :class="`icon-${it.status}`">
                  <component :is="it.status === 'fault' ? 'WarningFilled' : it.status === 'congested' ? 'Warning' : 'CircleCheckFilled'" />
                </el-icon>
                <div class="info">
                  <div class="name">{{ it.name }}</div>
                  <div class="sub">{{ it.area }} · {{ it.lanes }}车道 · {{ signalTypeLabel(it.signalType) }}</div>
                </div>
              </div>
              <el-tag :type="statusTag(it.status)" effect="dark" size="small">
                {{ statusLabel(it.status) }}
              </el-tag>
            </div>
          </div>
        </el-card>
      </el-col>

      <el-col :span="14">
        <el-card v-if="selected">
          <template #header>
            <div class="header-flex">
              <span>{{ selected.name }} - 配时方案</span>
              <div>
                <el-button size="small" @click="regenerateSelected">
                  <el-icon><Refresh /></el-icon>重新计算
                </el-button>
                <el-button size="small" type="warning" @click="busPriority = !busPriority">
                  {{ busPriority ? '关闭' : '启用' }}公交优先
                </el-button>
                <el-button size="small" type="danger" @click="emergency = !emergency">
                  {{ emergency ? '取消' : '触发' }}紧急车辆
                </el-button>
              </div>
            </div>
          </template>

          <div v-if="timing">
            <el-descriptions :column="3" border size="small">
              <el-descriptions-item label="周期时长">
                <span class="value">{{ timing.cycleLength }} 秒</span>
              </el-descriptions-item>
              <el-descriptions-item label="时段">
                <el-tag size="small">{{ timeSlotLabel(timing.timeSlot) }}</el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="生成时间">
                {{ dayjs(timing.generatedAt).format('HH:mm:ss') }}
              </el-descriptions-item>
              <el-descriptions-item label="公交优先">
                {{ timing.isBusPriority ? '已启用' : '未启用' }}
              </el-descriptions-item>
              <el-descriptions-item label="紧急车辆">
                {{ timing.isEmergencyOverride ? '触发中' : '正常' }}
              </el-descriptions-item>
              <el-descriptions-item label="方案ID">
                <span class="mono">{{ timing.id.slice(0, 8) }}</span>
              </el-descriptions-item>
            </el-descriptions>

            <el-divider content-position="left">相位时间分配</el-divider>
            <div ref="phaseChartRef" class="phase-chart"></div>

            <el-divider content-position="left">配时详情</el-divider>
            <el-table :data="timing.phases" size="small" stripe>
              <el-table-column prop="direction" label="相位" width="120" />
              <el-table-column label="绿灯" align="center">
                <template #default="{ row }">
                  <span class="green-light">{{ row.greenTime }}s</span>
                </template>
              </el-table-column>
              <el-table-column label="黄灯" align="center">
                <template #default="{ row }">
                  <span class="yellow-light">{{ row.yellowTime }}s</span>
                </template>
              </el-table-column>
              <el-table-column label="红灯" align="center">
                <template #default="{ row }">
                  <span class="red-light">{{ row.redTime }}s</span>
                </template>
              </el-table-column>
              <el-table-column label="总时长" align="center">
                <template #default="{ row }">
                  {{ row.greenTime + row.yellowTime }}s
                </template>
              </el-table-column>
            </el-table>

            <el-divider content-position="left">最近车流量数据</el-divider>
            <div ref="flowChartRef" class="flow-chart"></div>
          </div>
          <div v-else class="empty">
            <el-empty description="暂无配时方案，点击上方按钮生成" />
          </div>
        </el-card>
        <el-card v-else class="empty-card">
          <el-empty description="请选择一个路口查看配时方案" :image-size="120" />
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, onMounted, nextTick, computed } from 'vue'
import * as echarts from 'echarts'
import dayjs from 'dayjs'
import { useIntersectionStore } from '@/stores/intersection'
import type { Intersection } from '@/types'
import { Refresh, WarningFilled, Warning, CircleCheckFilled } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

const store = useIntersectionStore()
const selectedId = ref<string | null>(null)
const busPriority = ref(false)
const emergency = ref(false)

const phaseChartRef = ref<HTMLElement>()
const flowChartRef = ref<HTMLElement>()
let phaseChart: echarts.ECharts | null = null
let flowChart: echarts.ECharts | null = null

const selected = computed<Intersection | null>(() => {
  return selectedId.value ? store.getIntersectionById(selectedId.value) || null : null
})

const timing = computed(() => {
  return selectedId.value ? store.getTimingByIntersection(selectedId.value) : null
})

function selectIntersection(it: Intersection) {
  selectedId.value = it.id
  busPriority.value = false
  emergency.value = false
  if (!timing.value) {
    store.regenerateTimingForIntersection(it.id)
  }
  nextTick(() => {
    renderCharts()
  })
}

function regenerateSelected() {
  if (!selected.value) return
  store.regenerateTimingForIntersection(selected.value.id, {
    busPriority: busPriority.value,
    emergency: emergency.value
  })
  ElMessage.success('配时方案已重新计算')
  nextTick(renderCharts)
}

function regenerateAll() {
  store.regenerateAllTimings()
  ElMessage.success('所有路口配时方案已重新计算')
  nextTick(renderCharts)
}

function renderCharts() {
  if (!timing.value) return

  if (phaseChartRef.value) {
    if (!phaseChart) phaseChart = echarts.init(phaseChartRef.value)
    phaseChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: ['绿灯', '黄灯', '红灯'], bottom: 0 },
      grid: { left: 40, right: 20, top: 20, bottom: 40 },
      xAxis: { type: 'category', data: timing.value.phases.map(p => p.direction) },
      yAxis: { type: 'value', name: '时间(秒)' },
      series: [
        { name: '绿灯', type: 'bar', stack: 'total', data: timing.value.phases.map(p => p.greenTime), itemStyle: { color: '#67c23a' } },
        { name: '黄灯', type: 'bar', stack: 'total', data: timing.value.phases.map(p => p.yellowTime), itemStyle: { color: '#e6a23c' } },
        { name: '红灯', type: 'bar', stack: 'total', data: timing.value.phases.map(p => p.redTime), itemStyle: { color: '#f56c6c' } }
      ]
    })
  }

  if (flowChartRef.value && selected.value) {
    if (!flowChart) flowChart = echarts.init(flowChartRef.value)
    const flows = store.trafficFlows.filter(f => f.intersectionId === selected.value?.id).slice(-12)
    flowChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 20, top: 20, bottom: 30 },
      xAxis: { type: 'category', data: flows.map(f => dayjs(f.timestamp).format('HH:mm')) },
      yAxis: { type: 'value', name: '车次' },
      series: [{
        type: 'bar',
        data: flows.map(f => f.vehicleCount),
        itemStyle: { color: '#409eff' },
        label: { show: true, position: 'top' }
      }]
    })
  }
}

watch(timing, () => {
  nextTick(renderCharts)
})

onMounted(() => {
  window.addEventListener('resize', () => {
    phaseChart?.resize()
    flowChart?.resize()
  })
  if (store.intersections.length > 0) {
    selectIntersection(store.intersections[0])
  }
})

function signalTypeLabel(t: string) {
  return { fixed: '固定配时', adaptive: '自适应', smart: '智能协同' }[t] || t
}
function statusLabel(s: string) {
  return { normal: '正常', congested: '拥堵', fault: '故障' }[s] || s
}
function statusTag(s: string) {
  return { normal: 'success', congested: 'warning', fault: 'danger' }[s] as any
}
function timeSlotLabel(t: string) {
  return { morning_peak: '早高峰', evening_peak: '晚高峰', normal: '平峰', night: '夜间' }[t] || t
}
</script>

<style scoped lang="scss">
.header-actions {
  display: flex;
  gap: 12px;
}
.header-flex {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
}

.intersection-list {
  max-height: 600px;
  overflow-y: auto;

  .intersection-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px;
    border-radius: 6px;
    cursor: pointer;
    margin-bottom: 6px;
    transition: all 0.2s;
    border: 1px solid transparent;

    &:hover {
      background: #f5f7fa;
    }

    &.active {
      background: #ecf5ff;
      border-color: #409eff;
    }

    .left {
      display: flex;
      align-items: center;
      gap: 10px;

      .el-icon {
        font-size: 22px;

        &.icon-normal { color: #67c23a; }
        &.icon-congested { color: #e6a23c; }
        &.icon-fault { color: #f56c6c; }
      }

      .info {
        .name {
          font-weight: 500;
          color: #303133;
        }
        .sub {
          font-size: 12px;
          color: #909399;
          margin-top: 2px;
        }
      }
    }
  }
}

.phase-chart {
  height: 220px;
}
.flow-chart {
  height: 200px;
}

.value {
  font-size: 18px;
  font-weight: 600;
  color: #409eff;
}
.mono {
  font-family: monospace;
  font-size: 12px;
  color: #909399;
}
.green-light { color: #67c23a; font-weight: 600; }
.yellow-light { color: #e6a23c; font-weight: 600; }
.red-light { color: #f56c6c; font-weight: 600; }

.empty-card {
  min-height: 500px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.empty {
  padding: 40px 0;
}
</style>
