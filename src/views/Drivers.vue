<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-title">司机管理</div>
      <div class="header-actions">
        <el-input v-model="searchText" placeholder="搜索司机姓名/工号" style="width: 240px;" clearable>
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button type="primary" @click="openDialog()">
          <el-icon><Plus /></el-icon>新增司机
        </el-button>
      </div>
    </div>

    <el-row :gutter="20" class="stats-row">
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">总司机数</div>
          <div class="stat-value">{{ store.drivers.length }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">在岗中</div>
          <div class="stat-value status-normal">{{ workingCount }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">可排班</div>
          <div class="stat-value" style="color: #409eff;">{{ availableCount }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card class="stat-card" shadow="hover">
          <div class="stat-label">今日平均工时</div>
          <div class="stat-value" style="color: #e6a23c;">{{ avgHours.toFixed(1) }}h</div>
        </el-card>
      </el-col>
    </el-row>

    <el-card>
      <el-table :data="filteredDrivers" stripe>
        <el-table-column label="工号" width="110">
          <template #default="{ row }">
            <span class="mono">{{ row.employeeNumber }}</span>
          </template>
        </el-table-column>
        <el-table-column label="姓名" width="100">
          <template #default="{ row }">
            <el-avatar :size="28" style="vertical-align: middle; margin-right: 8px;">{{ row.name.charAt(0) }}</el-avatar>
            {{ row.name }}
          </template>
        </el-table-column>
        <el-table-column prop="phone" label="联系电话" width="140" />
        <el-table-column prop="licenseType" label="驾照类型" width="100" align="center">
          <template #default="{ row }">
            <el-tag type="success" effect="light" size="small">{{ row.licenseType }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)" effect="light" size="small">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="今日工时" width="200">
          <template #default="{ row }">
            <el-progress
              :percentage="Math.min(100, Math.round((row.workedHoursToday / row.maxWorkHours) * 100))"
              :color="row.workedHoursToday >= row.maxWorkHours ? '#f56c6c' : '#67c23a'"
              :format="() => `${row.workedHoursToday.toFixed(1)}/${row.maxWorkHours}h`"
            />
          </template>
        </el-table-column>
        <el-table-column label="最大工时(h)" width="100" align="center" prop="maxWorkHours" />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
            <el-button size="small" type="warning" link @click="toggleStatus(row)">
              {{ row.status === 'working' ? '休息' : '上岗' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑司机' : '新增司机'" width="520px">
      <el-form :model="formData" label-width="100px" :rules="formRules" ref="formRef">
        <el-form-item label="姓名" prop="name">
          <el-input v-model="formData.name" placeholder="请输入司机姓名" />
        </el-form-item>
        <el-form-item label="工号" prop="employeeNumber">
          <el-input v-model="formData.employeeNumber" placeholder="请输入工号" />
        </el-form-item>
        <el-form-item label="联系电话" prop="phone">
          <el-input v-model="formData.phone" placeholder="请输入联系电话" />
        </el-form-item>
        <el-form-item label="驾照类型" prop="licenseType">
          <el-select v-model="formData.licenseType" style="width: 100%;">
            <el-option label="A1" value="A1" />
            <el-option label="A2" value="A2" />
            <el-option label="A3" value="A3" />
            <el-option label="B1" value="B1" />
          </el-select>
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="每日最大工时" prop="maxWorkHours">
              <el-input-number v-model="formData.maxWorkHours" :min="4" :max="12" :step="0.5" style="width: 100%;" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="今日已工作" prop="workedHoursToday">
              <el-input-number v-model="formData.workedHoursToday" :min="0" :max="formData.maxWorkHours" :step="0.5" style="width: 100%;" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="当前状态" prop="status">
          <el-radio-group v-model="formData.status">
            <el-radio value="available">待班</el-radio>
            <el-radio value="working">在岗</el-radio>
            <el-radio value="resting">休息</el-radio>
            <el-radio value="leave">请假</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useBusStore } from '@/stores/bus'
import type { Driver } from '@/types'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { Search, Plus } from '@element-plus/icons-vue'

const store = useBusStore()

const searchText = ref('')
const dialogVisible = ref(false)
const formRef = ref<FormInstance>()
const editing = ref<Driver | null>(null)

const formData = reactive({
  name: '',
  employeeNumber: '',
  phone: '',
  licenseType: 'A1',
  maxWorkHours: 8,
  workedHoursToday: 0,
  status: 'available' as Driver['status']
})

const formRules: FormRules = {
  name: [{ required: true, message: '请输入姓名', trigger: 'blur' }],
  employeeNumber: [{ required: true, message: '请输入工号', trigger: 'blur' }],
  phone: [{ required: true, message: '请输入电话', trigger: 'blur' }]
}

const filteredDrivers = computed(() => {
  if (!searchText.value) return store.drivers
  const kw = searchText.value.toLowerCase()
  return store.drivers.filter(d =>
    d.name.toLowerCase().includes(kw) || d.employeeNumber.toLowerCase().includes(kw)
  )
})

const workingCount = computed(() => store.drivers.filter(d => d.status === 'working').length)
const availableCount = computed(() => store.drivers.filter(d => d.status === 'available' || d.status === 'working').length)
const avgHours = computed(() => {
  if (store.drivers.length === 0) return 0
  const total = store.drivers.reduce((s, d) => s + d.workedHoursToday, 0)
  return total / store.drivers.length
})

function openDialog(row?: Driver) {
  if (row) {
    editing.value = row
    Object.assign(formData, { ...row })
  } else {
    editing.value = null
    Object.assign(formData, {
      name: '',
      employeeNumber: `DR${String(store.drivers.length + 1).padStart(3, '0')}`,
      phone: '',
      licenseType: 'A1',
      maxWorkHours: 8,
      workedHoursToday: 0,
      status: 'available'
    })
  }
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!formRef.value) return
  await formRef.value.validate()
  if (editing.value) {
    store.updateDriver(editing.value.id, formData)
    ElMessage.success('更新成功')
  } else {
    store.addDriver(formData)
    ElMessage.success('新增成功')
  }
  dialogVisible.value = false
}

function toggleStatus(d: Driver) {
  store.updateDriver(d.id, { status: d.status === 'working' ? 'resting' : 'working' })
  ElMessage.success('状态已更新')
}

function statusLabel(s: string) {
  return { available: '待班', working: '在岗', resting: '休息', leave: '请假' }[s] || s
}
function statusTag(s: string) {
  return { available: 'info', working: 'success', resting: 'warning', leave: 'danger' }[s] as any || 'info'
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
</style>
