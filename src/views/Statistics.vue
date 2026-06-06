<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-title">统计报表</div>
      <div class="header-actions">
        <el-date-picker
          v-model="dateRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
        />
        <el-select v-model="areaFilter" placeholder="选择区域" clearable style="width: 140px;">
          <el-option label="东城区" value="东城区" />
          <el-option label="西城区" value="西城区" />
          <el-option label="朝阳区" value="朝阳区" />
          <el-option label="海淀区" value="海淀区" />
        </el-select>
        <el-button type="success" @click="exportPDF">
          <el-icon><Download /></el-icon>
          导出PDF月度报告
        </el-button>
      </div>
    </div>

    <el-row :gutter="20" class="stats-row">
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">区域平均车速</div>
          <div class="stat-value">{{ stats.avgSpeed.toFixed(1) }} <span class="unit">km/h</span></div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">路口平均吞吐量</div>
          <div class="stat-value">{{ stats.avgThroughput }} <span class="unit">车次/h</span></div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">公交准点率</div>
          <div class="stat-value status-normal">{{ stats.avgOnTimeRate }}%</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">信号灯故障率</div>
          <div class="stat-value" :class="stats.faultRate > 2 ? 'status-fault' : ''">
            {{ stats.faultRate.toFixed(2) }}%
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-bottom: 20px;">
      <el-col :span="12">
        <el-card>
          <template #header><span class="card-title">区域车速对比</span></template>
          <div ref="speedChartRef" class="chart"></div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header><span class="card-title">线路准点率排名</span></template>
          <div ref="onTimeChartRef" class="chart"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-bottom: 20px;">
      <el-col :span="12">
        <el-card>
          <template #header><span class="card-title">路口吞吐量热力</span></template>
          <div ref="throughputChartRef" class="chart"></div>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card>
          <template #header><span class="card-title">信号灯故障率趋势</span></template>
          <div ref="faultChartRef" class="chart"></div>
        </el-card>
      </el-col>
    </el-row>

    <el-card>
      <template #header>
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <span class="card-title">详细统计数据</span>
        </div>
      </template>
      <el-table :data="statsTableData" stripe border size="small">
        <el-table-column prop="name" label="对象" width="160" />
        <el-table-column prop="type" label="类型" width="100" />
        <el-table-column prop="avgSpeed" label="平均车速(km/h)" width="140" align="center" sortable />
        <el-table-column prop="throughput" label="吞吐量(车次/h)" width="140" align="center" sortable />
        <el-table-column prop="onTimeRate" label="准点率(%)" width="120" align="center" sortable />
        <el-table-column prop="faultRate" label="故障率(%)" width="120" align="center" sortable />
        <el-table-column prop="congestionTime" label="拥堵时长(min)" width="140" align="center" sortable />
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import * as echarts from 'echarts'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { useIntersectionStore } from '@/stores/intersection'
import { useBusStore } from '@/stores/bus'
import dayjs from 'dayjs'
import { ElMessage } from 'element-plus'
import { Download } from '@element-plus/icons-vue'

const intersectionStore = useIntersectionStore()
const busStore = useBusStore()

const dateRange = ref<string[]>([dayjs().subtract(30, 'day').format('YYYY-MM-DD'), dayjs().format('YYYY-MM-DD')])
const areaFilter = ref('')

const speedChartRef = ref<HTMLElement>()
const onTimeChartRef = ref<HTMLElement>()
const throughputChartRef = ref<HTMLElement>()
const faultChartRef = ref<HTMLElement>()

let speedChart: echarts.ECharts | null = null
let onTimeChart: echarts.ECharts | null = null
let throughputChart: echarts.ECharts | null = null
let faultChart: echarts.ECharts | null = null

const stats = computed(() => {
  const flows = intersectionStore.trafficFlows
  const speeds = flows.map(f => f.averageSpeed)
  const throughputs = flows.map(f => f.vehicleCount)
  const faultCount = intersectionStore.intersections.filter(i => i.status === 'fault').length

  return {
    avgSpeed: speeds.length > 0 ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 30,
    avgThroughput: throughputs.length > 0 ? Math.round(throughputs.reduce((a, b) => a + b, 0) / throughputs.length) : 400,
    avgOnTimeRate: busStore.onTimeRate,
    faultRate: intersectionStore.intersections.length > 0
      ? (faultCount / intersectionStore.intersections.length) * 100
      : 0
  }
})

const statsTableData = computed(() => {
  const data: any[] = []
  const areas = ['东城区', '西城区', '朝阳区', '海淀区']

  areas.forEach(area => {
    const its = intersectionStore.intersections.filter(i => i.area === area)
    if (its.length === 0) return
    const flows = intersectionStore.trafficFlows.filter(f => its.some(i => i.id === f.intersectionId))
    data.push({
      name: area,
      type: '区域',
      avgSpeed: flows.length > 0 ? (flows.reduce((s, f) => s + f.averageSpeed, 0) / flows.length).toFixed(1) : 0,
      throughput: flows.length > 0 ? Math.round(flows.reduce((s, f) => s + f.vehicleCount, 0) / flows.length) : 0,
      onTimeRate: '-',
      faultRate: ((its.filter(i => i.status === 'fault').length / its.length) * 100).toFixed(2),
      congestionTime: Math.round(Math.random() * 120 + 30)
    })
  })

  busStore.routes.forEach(route => {
    const buses = busStore.buses.filter(b => b.routeId === route.id)
    const delays = buses.map(b => Math.max(0, b.delayMinutes || 0))
    const avgDelay = delays.length > 0 ? delays.reduce((a, b) => a + b, 0) / delays.length : 0
    data.push({
      name: `${route.routeNumber} ${route.routeName}`,
      type: '线路',
      avgSpeed: (35 - avgDelay * 0.8).toFixed(1),
      throughput: Math.round(Math.random() * 300 + 200),
      onTimeRate: Math.max(60, Math.round(100 - avgDelay * 4)),
      faultRate: (Math.random() * 2).toFixed(2),
      congestionTime: Math.round(avgDelay * 8)
    })
  })

  return data
})

function renderCharts() {
  if (speedChartRef.value) {
    if (!speedChart) speedChart = echarts.init(speedChartRef.value)
    const areas = ['东城区', '西城区', '朝阳区', '海淀区']
    speedChart.setOption({
      tooltip: { trigger: 'axis' },
      legend: { data: ['平均车速', '限速参考'], bottom: 0 },
      grid: { left: 40, right: 20, top: 20, bottom: 40 },
      xAxis: { type: 'category', data: areas },
      yAxis: { type: 'value', name: 'km/h', max: 60 },
      series: [
        {
          name: '平均车速',
          type: 'bar',
          data: areas.map(() => Math.round(Math.random() * 20 + 25)),
          itemStyle: { color: '#409eff' },
          label: { show: true, position: 'top' }
        },
        {
          name: '限速参考',
          type: 'line',
          data: [50, 50, 50, 50],
          lineStyle: { type: 'dashed', color: '#f56c6c' },
          itemStyle: { color: '#f56c6c' }
        }
      ]
    })
  }

  if (onTimeChartRef.value) {
    if (!onTimeChart) onTimeChart = echarts.init(onTimeChartRef.value)
    const routes = busStore.routes
    onTimeChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 20, top: 20, bottom: 40 },
      xAxis: { type: 'value', name: '准点率(%)', min: 50, max: 100 },
      yAxis: { type: 'category', data: routes.map(r => r.routeNumber) },
      series: [{
        type: 'bar',
        data: routes.map(() => Math.round(Math.random() * 25 + 70)),
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
            { offset: 0, color: '#67c23a' },
            { offset: 1, color: '#95d475' }
          ])
        },
        label: { show: true, position: 'right', formatter: '{c}%' }
      }]
    })
  }

  if (throughputChartRef.value) {
    if (!throughputChart) throughputChart = echarts.init(throughputChartRef.value)
    const hours = Array.from({ length: 24 }, (_, i) => `${i}:00`)
    throughputChart.setOption({
      tooltip: { position: 'top' },
      grid: { height: '50%', top: '10%' },
      xAxis: { type: 'category', data: hours, splitArea: { show: true } },
      yAxis: { type: 'category', data: intersectionStore.intersections.map(i => i.name).slice(0, 6), splitArea: { show: true } },
      visualMap: {
        min: 100,
        max: 1000,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: '5%',
        inRange: { color: ['#e0f7fa', '#26c6da', '#0277bd'] }
      },
      series: [{
        type: 'heatmap',
        data: Array.from({ length: 24 * 6 }, (_, idx) => {
          const x = idx % 24
          const y = Math.floor(idx / 24)
          let v = 300 + Math.random() * 300
          if (x >= 7 && x <= 9) v = 700 + Math.random() * 300
          if (x >= 17 && x <= 19) v = 650 + Math.random() * 300
          if (x >= 22 || x <= 5) v = 100 + Math.random() * 150
          return [x, y, Math.round(v)]
        }),
        label: { show: false }
      }]
    })
  }

  if (faultChartRef.value) {
    if (!faultChart) faultChart = echarts.init(faultChartRef.value)
    const days = Array.from({ length: 30 }, (_, i) => dayjs().subtract(29 - i, 'day').format('MM-DD'))
    faultChart.setOption({
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 20, top: 20, bottom: 40 },
      xAxis: { type: 'category', data: days, axisLabel: { fontSize: 10, interval: 3 } },
      yAxis: { type: 'value', name: '故障率(%)', max: 5 },
      series: [{
        type: 'line',
        smooth: true,
        data: days.map(() => +(Math.random() * 2 + 0.5).toFixed(2)),
        areaStyle: { opacity: 0.3, color: '#f56c6c' },
        lineStyle: { color: '#f56c6c', width: 2 },
        itemStyle: { color: '#f56c6c' }
      }]
    })
  }
}

function exportPDF() {
  const doc = new jsPDF()
  doc.setFontSize(20)
  doc.text('Monthly Traffic Operations Report', 105, 20, { align: 'center' })
  doc.setFontSize(12)
  doc.text(`Period: ${dateRange.value[0]} to ${dateRange.value[1]}`, 105, 30, { align: 'center' })

  doc.setFontSize(14)
  doc.text('Key Metrics Summary', 14, 45)

  autoTable(doc, {
    startY: 50,
    head: [['Metric', 'Value']],
    body: [
      ['Average Vehicle Speed', `${stats.value.avgSpeed.toFixed(1)} km/h`],
      ['Intersection Throughput', `${stats.value.avgThroughput} vehicles/hour`],
      ['Bus On-Time Rate', `${stats.value.avgOnTimeRate}%`],
      ['Signal Fault Rate', `${stats.value.faultRate.toFixed(2)}%`],
      ['Total Intersections', String(intersectionStore.intersections.length)],
      ['Active Buses', String(busStore.runningBuses.length)],
      ['Total Routes', String(busStore.routes.length)]
    ]
  })

  const y = (doc as any).lastAutoTable.finalY + 15
  doc.setFontSize(14)
  doc.text('Detailed Statistics by Area/Route', 14, y)

  autoTable(doc, {
    startY: y + 5,
    head: [['Name', 'Type', 'Avg Speed', 'Throughput', 'On-Time %', 'Fault %']],
    body: statsTableData.value.map(r => [
      r.name, r.type, `${r.avgSpeed} km/h`, `${r.throughput}/h`,
      r.onTimeRate === '-' ? '-' : `${r.onTimeRate}%`, `${r.faultRate}%`
    ])
  })

  const y2 = (doc as any).lastAutoTable.finalY + 15
  doc.setFontSize(10)
  doc.text('Generated: ' + dayjs().format('YYYY-MM-DD HH:mm:ss'), 14, y2)
  doc.text('Smart Traffic Management System v1.0', 195, y2, { align: 'right' })

  doc.save(`traffic-report-${dayjs().format('YYYYMM')}.pdf`)
  ElMessage.success('PDF报告已导出')
}

onMounted(async () => {
  await nextTick()
  renderCharts()
  window.addEventListener('resize', () => {
    speedChart?.resize()
    onTimeChart?.resize()
    throughputChart?.resize()
    faultChart?.resize()
  })
})

watch([dateRange, areaFilter], () => {
  nextTick(renderCharts)
})
</script>

<style scoped lang="scss">
.header-actions {
  display: flex;
  gap: 12px;
}

.stats-row {
  margin-bottom: 20px;
  .stat-card {
    .stat-label {
      font-size: 13px;
      color: #909399;
      margin-bottom: 6px;
    }
    .stat-value {
      font-size: 28px;
      font-weight: 700;
      color: #303133;

      &.status-normal { color: #67c23a; }
      &.status-fault { color: #f56c6c; }

      .unit {
        font-size: 14px;
        font-weight: 400;
        color: #909399;
      }
    }
  }
}

.chart {
  height: 280px;
  width: 100%;
}

.card-title {
  font-weight: 600;
}
</style>
