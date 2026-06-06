<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-title">公交调度排班</div>
      <div class="header-actions">
        <el-select v-model="selectedRouteId" placeholder="选择线路" style="width: 240px;">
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
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">今日排班总数</div>
          <div class="stat-value">{{ filteredSchedules.length }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">司机已确认</div>
          <div class="stat-value status-normal">{{ confirmedCount }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">调班申请</div>
          <div class="stat-value" style="color: #e6a23c;">{{ adjustmentCount }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">已完成班次</div>
          <div class="stat-value" style="color: #409eff;">{{ completedCount }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-card>
      <el-tabs v-model="activeTab">
        <el-tab-pane label="排班列表" name="list">
          <el-table :data="filteredSchedules" stripe>
            <el-table-column label="发车时间" prop="departureTime" width="100" sortable />
            <el-table-column label="到达时间" prop="arrivalTime" width="100" />
            <el-table-column label="线路" width="120">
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
            <el-table-column label="状态" width="130" align="center">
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
            <el-table-column label="操作" width="260" fixed="right">
              <template #default="{ row }">
                <el-button v-if="row.status === 'pending'" size="small" type="success" link @click="confirmTask(row)">
                  确认排班
                </el-button>
                <el-button v-if="row.status === 'adjustment_requested'" size="small" type="success" link @click="approveTask(row, true)">
                  同意调班
                </el-button>
                <el-button v-if="row.status === 'adjustment_requested'" size="small" type="danger" link @click="approveTask(row, false)">
                  驳回
                </el-button>
                <el-button size="small" type="primary" link @click="openAdjustDialog(row)">
                  申请调班
                </el-button>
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
                  :style="{
                    left: timeToPercent(task.departureTime) + '%',
                    width: Math.max(2, timeToPercent(task.arrivalTime) - timeToPercent(task.departureTime)) + '%',
                    background: route.color + 'cc'
                  }"
                  @click="viewTask(task)"
                >
                  <span class="task-bus">{{ getBus(task.busId)?.plateNumber?.slice(-4) }}</span>
                </div>
              </div>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <el-dialog v-model="adjustDialogVisible" title="申请调班" width="480px">
      <el-form :model="adjustForm" label-width="100px">
        <el-form-item label="调班原因">
          <el-input v-model="adjustForm.reason" type="textarea" :rows="4" placeholder="请说明调班原因" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="adjustDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitAdjust">提交申请</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="taskDialogVisible" title="班次详情" width="520px">
      <el-descriptions v-if="currentTask" :column="2" border>
        <el-descriptions-item label="线路">{{ getRoute(currentTask.routeId)?.routeNumber }} {{ getRoute(currentTask.routeId)?.routeName }}</el-descriptions-item>
        <el-descriptions-item label="班次ID"><span class="mono">{{ currentTask.id.slice(0, 12) }}</span></el-descriptions-item>
        <el-descriptions-item label="发车时间">{{ currentTask.departureTime }}</el-descriptions-item>
        <el-descriptions-item label="到达时间">{{ currentTask.arrivalTime }}</el-descriptions-item>
        <el-descriptions-item label="车辆">{{ getBus(currentTask.busId)?.plateNumber }} ({{ getBus(currentTask.busId)?.vehicleModel }})</el-descriptions-item>
        <el-descriptions-item label="司机">{{ getDriver(currentTask.driverId)?.name }} ({{ getDriver(currentTask.driverId)?.employeeNumber }})</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="statusTag(currentTask.status)">{{ statusLabel(currentTask.status) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="是否确认">{{ currentTask.confirmed ? '已确认' : '未确认' }}</el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useBusStore } from '@/stores/bus'
import type { ScheduleTask, BusRoute, Driver, Bus } from '@/types'
import { ElMessage } from 'element-plus'
import { Refresh, Promotion } from '@element-plus/icons-vue'

const store = useBusStore()

const activeTab = ref('list')
const selectedRouteId = ref<string>(store.routes[0]?.id || '')
const adjustDialogVisible = ref(false)
const taskDialogVisible = ref(false)
const currentTask = ref<ScheduleTask | null>(null)
const adjustingTask = ref<ScheduleTask | null>(null)
const adjustForm = reactive({ reason: '' })

const filteredSchedules = computed(() => {
  if (!selectedRouteId.value) return store.schedules
  return store.schedules.filter(s => s.routeId === selectedRouteId.value)
})

const confirmedCount = computed(() => filteredSchedules.value.filter(s => s.status === 'confirmed').length)
const adjustmentCount = computed(() => filteredSchedules.value.filter(s => s.status === 'adjustment_requested').length)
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

function regenerateSchedule() {
  store.generateDailyScheduleData()
  ElMessage.success('排班已重新生成')
}

function pushAllTasks() {
  ElMessage.success(`已推送 ${filteredSchedules.value.length} 条排班任务到司机终端`)
}

function confirmTask(task: ScheduleTask) {
  store.confirmSchedule(task.id)
  ElMessage.success('班次已确认')
}

function approveTask(task: ScheduleTask, approve: boolean) {
  store.approveAdjustment(task.id, approve)
  ElMessage.success(approve ? '已同意调班' : '已驳回调班申请')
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
  store.requestAdjustment(adjustingTask.value.id, adjustForm.reason)
  ElMessage.success('调班申请已提交，等待调度主管审批')
  adjustDialogVisible.value = false
}

function viewTask(task: ScheduleTask) {
  currentTask.value = task
  taskDialogVisible.value = true
}

function statusLabel(s: string) {
  return { pending: '待确认', confirmed: '已确认', completed: '已完成', cancelled: '已取消', adjustment_requested: '调班申请中' }[s] || s
}
function statusTag(s: string): 'info' | 'success' | 'warning' | 'danger' {
  return { pending: 'warning', confirmed: 'success', completed: 'info', cancelled: 'danger', adjustment_requested: 'warning' }[s] as any || 'info'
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

      &.status-normal {
        color: #67c23a;
      }
    }
  }
}

.mono {
  font-family: monospace;
  color: #606266;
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

      .task-bus {
        white-space: nowrap;
      }
    }
  }
}
</style>
