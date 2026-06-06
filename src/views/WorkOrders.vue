<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-title">维修工单管理</div>
      <div class="header-actions">
        <el-select v-model="statusFilter" placeholder="状态筛选" clearable style="width: 150px;">
          <el-option label="待处理" value="open" />
          <el-option label="处理中" value="in_progress" />
          <el-option label="已完成" value="completed" />
          <el-option label="已关闭" value="closed" />
        </el-select>
        <el-select v-model="typeFilter" placeholder="类型筛选" clearable style="width: 150px;">
          <el-option label="信号灯维修" value="signal_repair" />
          <el-option label="车辆维保" value="bus_maintenance" />
        </el-select>
        <el-button type="primary" @click="openDialog()">
          <el-icon><Plus /></el-icon>新增工单
        </el-button>
      </div>
    </div>

    <el-row :gutter="20" class="stats-row">
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">待处理工单</div>
          <div class="stat-value status-fault">{{ store.workOrders.filter(w => w.status === 'open').length }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">处理中</div>
          <div class="stat-value" style="color: #e6a23c;">{{ store.workOrders.filter(w => w.status === 'in_progress').length }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">紧急工单</div>
          <div class="stat-value status-fault">{{ criticalCount }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">本月已完成</div>
          <div class="stat-value status-normal">{{ store.workOrders.filter(w => w.status === 'completed').length }}</div>
        </el-card>
      </el-col>
    </el-row>

    <el-card>
      <el-table :data="filteredOrders" stripe>
        <el-table-column label="工单编号" width="140">
          <template #default="{ row }">
            <span class="mono">#{{ row.id.slice(0, 8).toUpperCase() }}</span>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="row.type === 'signal_repair' ? 'danger' : 'warning'" effect="light" size="small">
              {{ typeLabel(row.type) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="priorityTag(row.priority)" effect="dark" size="small">
              {{ priorityLabel(row.priority) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="目标" width="180">
          <template #default="{ row }">
            {{ row.targetName }}
          </template>
        </el-table-column>
        <el-table-column label="描述" min-width="200" show-overflow-tooltip prop="description" />
        <el-table-column label="派单班组" width="120" prop="assignedTeam" />
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)" effect="light" size="small">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">
            {{ formatTime(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button v-if="row.status === 'open'" size="small" type="primary" link @click="startWork(row)">
              开始处理
            </el-button>
            <el-button v-if="row.status === 'in_progress'" size="small" type="success" link @click="completeWork(row)">
              完成
            </el-button>
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="editingOrder ? '编辑工单' : '新增工单'" width="560px">
      <el-form :model="formData" label-width="100px" :rules="formRules" ref="formRef">
        <el-form-item label="工单类型" prop="type">
          <el-radio-group v-model="formData.type">
            <el-radio value="signal_repair">信号灯维修</el-radio>
            <el-radio value="bus_maintenance">车辆维保</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="故障目标" prop="targetId">
          <el-select v-model="formData.targetId" style="width: 100%;" @change="onTargetChange">
            <template v-if="formData.type === 'signal_repair'">
              <el-option v-for="it in intersectionStore.intersections" :key="it.id" :label="it.name" :value="it.id" />
            </template>
            <template v-else>
              <el-option v-for="bus in store.buses" :key="bus.id" :label="bus.plateNumber + ' ' + bus.vehicleModel" :value="bus.id" />
            </template>
          </el-select>
        </el-form-item>
        <el-form-item label="故障描述" prop="description">
          <el-input v-model="formData.description" type="textarea" :rows="3" placeholder="请详细描述故障情况" />
        </el-form-item>
        <el-form-item label="优先级" prop="priority">
          <el-radio-group v-model="formData.priority">
            <el-radio value="low">低</el-radio>
            <el-radio value="medium">中</el-radio>
            <el-radio value="high">高</el-radio>
            <el-radio value="critical">紧急</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="派单班组" prop="assignedTeam">
          <el-select v-model="formData.assignedTeam" style="width: 100%;">
            <el-option label="维修一班" value="维修一班" />
            <el-option label="维修二班" value="维修二班" />
            <el-option label="维修三班" value="维修三班" />
            <el-option label="应急抢修队" value="应急抢修队" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="editingOrder" label="处理状态">
          <el-radio-group v-model="formData.status">
            <el-radio value="open">待处理</el-radio>
            <el-radio value="in_progress">处理中</el-radio>
            <el-radio value="completed">已完成</el-radio>
            <el-radio value="closed">已关闭</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch } from 'vue'
import { useBusStore } from '@/stores/bus'
import { useIntersectionStore } from '@/stores/intersection'
import type { WorkOrder } from '@/types'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import dayjs from 'dayjs'
import { Plus } from '@element-plus/icons-vue'

const store = useBusStore()
const intersectionStore = useIntersectionStore()

const statusFilter = ref('')
const typeFilter = ref('')
const dialogVisible = ref(false)
const formRef = ref<FormInstance>()
const editingOrder = ref<WorkOrder | null>(null)

const formData = reactive({
  type: 'signal_repair' as WorkOrder['type'],
  targetId: '',
  targetName: '',
  description: '',
  priority: 'medium' as WorkOrder['priority'],
  assignedTeam: '维修一班',
  status: 'open' as WorkOrder['status']
})

const formRules: FormRules = {
  type: [{ required: true, message: '请选择类型', trigger: 'change' }],
  targetId: [{ required: true, message: '请选择目标', trigger: 'change' }],
  description: [{ required: true, message: '请输入故障描述', trigger: 'blur' }],
  priority: [{ required: true, message: '请选择优先级', trigger: 'change' }],
  assignedTeam: [{ required: true, message: '请选择班组', trigger: 'change' }]
}

const criticalCount = computed(() =>
  store.workOrders.filter(w => (w.status === 'open' || w.status === 'in_progress') && w.priority === 'critical').length
)

const filteredOrders = computed(() => {
  return store.workOrders.filter(w => {
    if (statusFilter.value && w.status !== statusFilter.value) return false
    if (typeFilter.value && w.type !== typeFilter.value) return false
    return true
  }).sort((a, b) => {
    const pOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 }
    return pOrder[a.priority] - pOrder[b.priority]
  })
})

watch(() => formData.type, () => {
  formData.targetId = ''
  formData.targetName = ''
})

function onTargetChange() {
  if (formData.type === 'signal_repair') {
    const it = intersectionStore.intersections.find(i => i.id === formData.targetId)
    formData.targetName = it?.name || ''
  } else {
    const bus = store.buses.find(b => b.id === formData.targetId)
    formData.targetName = bus?.plateNumber || ''
  }
}

function openDialog(order?: WorkOrder) {
  if (order) {
    editingOrder.value = order
    Object.assign(formData, { ...order })
  } else {
    editingOrder.value = null
    Object.assign(formData, {
      type: 'signal_repair',
      targetId: '',
      targetName: '',
      description: '',
      priority: 'medium',
      assignedTeam: '维修一班',
      status: 'open'
    })
  }
  dialogVisible.value = true
}

async function submitForm() {
  if (!formRef.value) return
  await formRef.value.validate()
  if (editingOrder.value) {
    store.updateWorkOrder(editingOrder.value.id, formData)
    ElMessage.success('工单已更新')
  } else {
    store.addWorkOrder(formData)
    ElMessage.success('工单已创建并派单')
  }
  dialogVisible.value = false
}

function startWork(order: WorkOrder) {
  store.updateWorkOrder(order.id, { status: 'in_progress' })
  ElMessage.success('已开始处理')
}

function completeWork(order: WorkOrder) {
  store.updateWorkOrder(order.id, { status: 'completed' })
  ElMessage.success('工单已完成')
}

function typeLabel(t: string) {
  return { signal_repair: '信号灯维修', bus_maintenance: '车辆维保' }[t] || t
}
function priorityLabel(p: string) {
  return { low: '低', medium: '中', high: '高', critical: '紧急' }[p] || p
}
function priorityTag(p: string): 'info' | 'warning' | 'danger' {
  return { low: 'info', medium: '', high: 'warning', critical: 'danger' }[p] as any || 'info'
}
function statusLabel(s: string) {
  return { open: '待处理', in_progress: '处理中', completed: '已完成', closed: '已关闭' }[s] || s
}
function statusTag(s: string) {
  return { open: 'danger', in_progress: 'warning', completed: 'success', closed: 'info' }[s] as any || 'info'
}
function formatTime(t: string) {
  return dayjs(t).format('YYYY-MM-DD HH:mm')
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
      &.status-fault {
        color: #f56c6c;
      }
    }
  }
}

.mono {
  font-family: monospace;
  font-weight: 600;
  color: #409eff;
}
</style>
