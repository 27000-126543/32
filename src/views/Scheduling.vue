<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-title">公交调度排班</div>
      <div class="header-actions">
        <el-select v-model="selectedRouteId" placeholder="选择线路" style="width: 240px;" clearable>
          <el-option v-for="r in store.routes" :key="r.id" :label="r.routeNumber + ' ' + r.routeName" :value="r.id" />
        </el-select>
        <el-button type="primary" @click="regenerateSchedule">
          <el-icon><Refresh /></el-icon>重新生成排班
        </el-button>
        <el-button type="success" @click="pushAllTasks">
          <el-icon><Promotion /></el-icon>推送所有任务
        </el-button>
      </div>
    </div>

    <el-row :gutter="20" class="stats-row">
      <el-col :span="5">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">今日排班总数</div>
          <div class="stat-value">{{ filteredSchedules.length }}</div>
        </el-card>
      </el-col>
      <el-col :span="5">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">司机已确认</div>
          <div class="stat-value status-normal">{{ confirmedCount }}</div>
        </el-card>
      </el-col>
      <el-col :span="5">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">调班申请待批</div>
          <div class="stat-value" style="color: #e6a23c;">{{ adjustmentCount }}</div>
        </el-card>
      </el-col>
      <el-col :span="5">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">待确认排班</div>
          <div class="stat-value" style="color: #409eff;">{{ pendingCount }}</div>
        </el-card>
      </el-col>
      <el-col :span="4">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">已完成班次</div>
          <div class="stat-value" style="color: #67c23a;">{{ completedCount }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-card v-if="adjustmentCount > 0" class="approval-card">
      <template #header>
        <div class="card-header approval-header">
          <span><el-icon style="color: #e6a23c;"><Warning /></el-icon> 调度主管审批区（待处理: {{ adjustmentCount }} 条）</span>
          <el-button size="small" type="warning" @click="batchApproveAll">
            一键批准所有调班申请
          </el-button>
        </div>
      </template>
      <el-table :data="pendingApprovals" size="small" stripe>
        <el-table-column label="申请时间" width="170">
          <template #default="{ row }">
            <span class="mono">{{ formatTaskTime(row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="线路" width="100">
          <template #default="{ row }">
            <el-tag v-if="getRoute(row.routeId)" :color="getRoute(row.routeId)?.color" effect="dark" size="small">
              {{ getRoute(row.routeId)?.routeNumber }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="司机" width="100">
          <template #default="{ row }">
            <el-avatar :size="20" style="vertical-align: middle; margin-right: 4px; font-size: 11px;">
              {{ getDriver(row.driverId)?.name?.charAt(0) || '?' }}
            </el-avatar>
            {{ getDriver(row.driverId)?.name || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="原计划班次" width="150">
          <template #default="{ row }">
            {{ row.departureTime }} - {{ row.arrivalTime }}
          </template>
        </el-table-column>
        <el-table-column label="调班原因" min-width="240">
          <template #default="{ row }">
            <span class="status-congested">{{ row.adjustmentReason }}</span>
          </template>
        </el-table-column>
        <el-table-column label="审批操作" width="220" fixed="right" align="center">
          <template #default="{ row }">
            <el-button type="success" size="small" @click="approveTask(row, true)">
              <el-icon><CircleCheckFilled /></el-icon>批准
            </el-button>
            <el-button type="danger" size="small" @click="approveTask(row, false)">
              <el-icon><CloseBold /></el-icon>驳回
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card>
      <el-tabs v-model="activeTab">
        <el-tab-pane label="排班列表" name="list">
          <el-table :data="filteredSchedules" stripe>
            <el-table-column label="发车时间" prop="departureTime" width="110" sortable />
            <el-table-column label="到达时间" prop="arrivalTime" width="110" />
            <el-table-column label="线路" width="100">
              <template #default="{ row }">
                <el-tag v-if="getRoute(row.routeId)" :color="getRoute(row.routeId)?.color" effect="dark" size="small">
                  {{ getRoute(row.routeId)?.routeNumber }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="车辆" width="120">
              <template #default="{ row }">
                <span class="mono">{{ getBus(row.busId)?.plateNumber || '-' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="司机" width="120">
              <template #default="{ row }">
                <el-avatar :size="22" style="vertical-align: middle; margin-right: 4px;">
                  {{ getDriver(row.driverId)?.name?.charAt(0) || '?' }}
                </el-avatar>
                {{ getDriver(row.driverId)?.name || '-' }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="140" align="center">
              <template #default="{ row }">
                <el-tag :type="statusTag(row.status)" effect="light" size="small">
                  {{ statusLabel(row.status) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="调班原因" min-width="180">
              <template #default="{ row }">
                <span v-if="row.adjustmentReason" class="status-congested">{{ row.adjustmentReason }}</span>
                <span v-else>-</span>
              </template>
            </el-table-column>
            <el-table-column label="司机终端操作" width="280" fixed="right">
              <template #default="{ row }">
                <div class="op-group">
                  <el-button
                    v-if="row.status === 'pending'"
                    size="small"
                    type="success"
                    @click="confirmTask(row)"
                  >
                    <el-icon><CircleCheckFilled /></el-icon>
                    司机确认
                  </el-button>
                  <el-button
                    v-if="row.status !== 'completed' && row.status !== 'cancelled' && row.status !== 'adjustment_requested'"
                    size="small"
                    type="warning"
                    @click="openAdjustDialog(row)"
                  >
                    <el-icon><EditPen /></el-icon>
                    申请调班
                  </el-button>
                  <el-button
                    v-if="row.status === 'adjustment_requested'"
                    size="small"
                    type="primary"
                    @click="approveTask(row, true)"
                  >
                    主管批准
                  </el-button>
                  <el-button
                    v-if="row.status === 'adjustment_requested'"
                    size="small"
                    type="danger"
                    @click="approveTask(row, false)"
                  >
                    主管驳回
                  </el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
        </el-tab-pane>

        <el-tab-pane label="时间轴视图" name="timeline">
          <div class="timeline-container">
            <div class="timeline-hours">
              <div v-for="h in 24" :key="h" class="hour-mark">{{ (h - 1).toString().padStart(2, '0') }}</div>
            </div>
            <div v-for="route in store.routes" :key="route.id" class="timeline-row">
              <div class="row-label" :style="{ background: route.color }">
                {{ route.routeNumber }}
              </div>
              <div class="timeline-content">
                <div
                  v-for="task in getRouteTasks(route.id)"
                  :key="task.id"
                  class="task-block"
                  :class="`task-${task.status}`"
                  :style="{
                    left: timeToPercent(task.departureTime) + '%',
                    width: Math.max(2, timeToPercent(task.arrivalTime) - timeToPercent(task.departureTime)) + '%',
                    background: getTaskColor(route.color, task.status)
                  }"
                  @click="viewTask(task)"
                  :title="`${getDriver(task.driverId)?.name || ''} - ${task.departureTime} - ${statusLabel(task.status)}`"
                >
                  <span class="task-bus">{{ getBus(task.busId)?.plateNumber?.slice(-4) }}</span>
                </div>
              </div>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <el-dialog v-model="adjustDialogVisible" title="司机申请调班" width="500px">
      <div v-if="adjustingTask" class="task-info">
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="线路">{{ getRoute(adjustingTask.routeId)?.routeNumber }} {{ getRoute(adjustingTask.routeId)?.routeName }}</el-descriptions-item>
          <el-descriptions-item label="发车时间">{{ adjustingTask.departureTime }}</el-descriptions-item>
          <el-descriptions-item label="司机">{{ getDriver(adjustingTask.driverId)?.name }} ({{ getDriver(adjustingTask.driverId)?.employeeNumber }})</el-descriptions-item>
          <el-descriptions-item label="车辆">{{ getBus(adjustingTask.busId)?.plateNumber }}</el-descriptions-item>
        </el-descriptions>
      </div>
      <el-divider />
      <el-form :model="adjustForm" label-width="100px">
        <el-form-item label="调班原因" required>
          <el-input
            v-model="adjustForm.reason"
            type="textarea"
            :rows="4"
            placeholder="请详细说明调班原因（如身体不适、家庭急事、车辆故障等）"
            maxlength="200"
            show-word-limit
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="adjustDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitAdjust">
          <el-icon><Promotion /></el-icon>提交申请（等待调度主管审批）
        </el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="taskDialogVisible" title="班次详情" width="560px">
      <el-descriptions v-if="currentTask" :column="2" border>
        <el-descriptions-item label="线路">
          <el-tag v-if="getRoute(currentTask.routeId)" :color="getRoute(currentTask.routeId)?.color" effect="dark">
            {{ getRoute(currentTask.routeId)?.routeNumber }}
          </el-tag>
          {{ getRoute(currentTask.routeId)?.routeName }}
        </el-descriptions-item>
        <el-descriptions-item label="班次ID"><span class="mono">{{ currentTask.id.slice(0, 12) }}</span></el-descriptions-item>
        <el-descriptions-item label="发车时间">{{ currentTask.departureTime }}</el-descriptions-item>
        <el-descriptions-item label="到达时间">{{ currentTask.arrivalTime }}</el-descriptions-item>
        <el-descriptions-item label="车辆">{{ getBus(currentTask.busId)?.plateNumber }} ({{ getBus(currentTask.busId)?.vehicleModel }})</el-descriptions-item>
        <el-descriptions-item label="司机">{{ getDriver(currentTask.driverId)?.name }} ({{ getDriver(currentTask.driverId)?.employeeNumber }})</el-descriptions-item>
        <el-descriptions-item label="任务状态">
          <el-tag :type="statusTag(currentTask.status)">{{ statusLabel(currentTask.status) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="司机确认">{{ currentTask.confirmed ? '已确认' : '未确认' }}</el-descriptions-item>
        <el-descriptions-item v-if="currentTask.adjustmentReason" label="调班原因" :span="2">
          <span class="status-congested">{{ currentTask.adjustmentReason }}</span>
        </el-descriptions-item>
      </el-descriptions>
      <template v-if="currentTask && currentTask.status === 'adjustment_requested'" #footer>
        <el-button type="success" @click="approveTask(currentTask, true)">
          调度主管：批准调班
        </el-button>
        <el-button type="danger" @click="approveTask(currentTask, false)">
          调度主管：驳回申请
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useBusStore } from '@/stores/bus'
import type { ScheduleTask, BusRoute, Driver, Bus } from '@/types'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import { Refresh, Promotion, Warning, CircleCheckFilled, CloseBold, EditPen } from '@element-plus/icons-vue'

const store = useBusStore()

const activeTab = ref('list')
const selectedRouteId = ref<string>('')
const adjustDialogVisible = ref(false)
const taskDialogVisible = ref(false)
const currentTask = ref<ScheduleTask | null>(null)
const adjustingTask = ref<ScheduleTask | null>(null)
const adjustForm = reactive({ reason: '' })

const pendingApprovals = computed(() => store.pendingApprovals)

const filteredSchedules = computed(() => {
  let list = store.schedules
  if (selectedRouteId.value) {
    list = list.filter(s => s.routeId === selectedRouteId.value)
  }
  return [...list].sort((a, b) => a.departureTime.localeCompare(b.departureTime))
})

const confirmedCount = computed(() => filteredSchedules.value.filter(s => s.status === 'confirmed').length)
const adjustmentCount = computed(() => pendingApprovals.value.length)
const pendingCount = computed(() => filteredSchedules.value.filter(s => s.status === 'pending').length)
const completedCount = computed(() => filteredSchedules.value.filter(s => s.status === 'completed').length)

function getRoute(id: string): BusRoute | undefined {
  return store.routes.find(r => r.id === id)
}
function getBus(id: string): Bus | undefined {
  return store.buses.find(b => b.id === id)
}
function getDriver(id: string): Driver | undefined {
  return store.drivers.find(d => d.id === id)
}

function getRouteTasks(routeId: string) {
  return store.schedules.filter(s => s.routeId === routeId).sort((a, b) => a.departureTime.localeCompare(b.departureTime))
}

function timeToPercent(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return ((h * 60 + m) / (24 * 60)) * 100
}

function getTaskColor(baseColor: string, status: string): string {
  switch (status) {
    case 'confirmed':
      return baseColor + 'dd'
    case 'completed':
      return '#67c23acc'
    case 'adjustment_requested':
      return '#e6a23ccc'
    case 'cancelled':
      return '#909399cc'
    default:
      return baseColor + '99'
  }
}

function regenerateSchedule() {
  ElMessageBox.confirm(
    '重新生成将覆盖当前所有排班数据，确定继续吗？',
    '提示',
    { type: 'warning', confirmButtonText: '确定重新生成', cancelButtonText: '取消' }
  ).then(() => {
    store.generateDailyScheduleData()
    ElMessage.success('排班已重新生成并推送到司机终端')
  }).catch(() => {})
}

function pushAllTasks() {
  ElMessage.success(`已推送 ${filteredSchedules.value.length} 条排班任务到司机终端`)
}

function confirmTask(task: ScheduleTask) {
  const driver = getDriver(task.driverId)
  const route = getRoute(task.routeId)
  store.confirmSchedule(task.id)
  ElMessage.success(`${driver?.name || '司机'} 已确认 ${route?.routeNumber || ''} ${task.departureTime} 发车任务`)
}

function approveTask(task: ScheduleTask, approve: boolean) {
  const driver = getDriver(task.driverId)
  store.approveAdjustment(task.id, approve)
  ElMessage.success(
    approve
      ? `调度主管已批准 ${driver?.name || '司机'} 的调班申请`
      : `调度主管已驳回 ${driver?.name || '司机'} 的调班申请`
  )
  if (currentTask.value?.id === task.id) {
    currentTask.value = store.schedules.find(s => s.id === task.id) || null
  }
}

function batchApproveAll() {
  ElMessageBox.confirm(
    `确定批准全部 ${pendingApprovals.value.length} 条调班申请？`,
    '批量审批',
    { type: 'warning' }
  ).then(() => {
    pendingApprovals.value.forEach(t => store.approveAdjustment(t.id, true))
    ElMessage.success(`已批准全部 ${pendingApprovals.value.length} 条调班申请`)
  }).catch(() => {})
}

function openAdjustDialog(task: ScheduleTask) {
  adjustingTask.value = task
  adjustForm.reason = ''
  adjustDialogVisible.value = true
}

function submitAdjust() {
  if (!adjustingTask.value) return
  if (!adjustForm.reason.trim()) {
    ElMessage.warning('请填写调班原因')
    return
  }
  if (adjustForm.reason.trim().length < 5) {
    ElMessage.warning('调班原因至少需要5个字符')
    return
  }
  store.requestAdjustment(adjustingTask.value.id, adjustForm.reason.trim())
  ElMessage.success('调班申请已提交，等待调度主管审批')
  adjustDialogVisible.value = false
}

function viewTask(task: ScheduleTask) {
  currentTask.value = task
  taskDialogVisible.value = true
}

function formatTaskTime(_task: ScheduleTask) {
  return dayjs().format('YYYY-MM-DD HH:mm')
}

function statusLabel(s: string) {
  return {
    pending: '待司机确认',
    confirmed: '司机已确认',
    completed: '已完成',
    cancelled: '已取消',
    adjustment_requested: '调班申请待批'
  }[s] || s
}
function statusTag(s: string): 'info' | 'success' | 'warning' | 'danger' {
  return {
    pending: 'warning',
    confirmed: 'success',
    completed: 'info',
    cancelled: 'danger',
    adjustment_requested: 'warning'
  }[s] as any || 'info'
}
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
      font-size: 26px;
      font-weight: 700;
      color: #303133;

      &.status-normal { color: #67c23a; }
    }
  }
}

.mono {
  font-family: monospace;
  color: #606266;
}

.approval-card {
  margin-bottom: 20px;
  border: 1px solid #e6a23c;
  box-shadow: 0 2px 12px rgba(230, 162, 60, 0.15);

  :deep(.el-card__header) {
    background: #fdf6ec;
    border-bottom: 1px solid #f5dab1;
  }
}

.approval-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
}

.op-group {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.task-info {
  margin-bottom: 8px;
}

.timeline-container {
  padding: 10px 0;
  overflow-x: auto;
}

.timeline-hours {
  display: flex;
  margin-left: 70px;
  border-bottom: 1px solid #ebeef5;
  padding-bottom: 6px;

  .hour-mark {
    flex: 1;
    font-size: 11px;
    color: #909399;
    text-align: center;
  }
}

.timeline-row {
  display: flex;
  align-items: stretch;
  border-bottom: 1px solid #f5f7fa;
  min-height: 50px;

  .row-label {
    width: 70px;
    min-width: 70px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font-weight: 600;
    font-size: 13px;
    border-radius: 4px;
    margin: 4px 8px 4px 0;
  }

  .timeline-content {
    flex: 1;
    position: relative;
    padding: 4px 0;
    min-height: 42px;

    .task-block {
      position: absolute;
      top: 8px;
      height: 32px;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-size: 11px;
      font-weight: 500;
      overflow: hidden;
      transition: all 0.2s;
      border: 1px solid rgba(255, 255, 255, 0.3);

      &:hover {
        transform: scaleY(1.1);
        z-index: 10;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
      }

      &.task-adjustment_requested {
        animation: blink 1.2s infinite;
      }

      .task-bus {
        white-space: nowrap;
      }
    }
  }
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
}
</style>
