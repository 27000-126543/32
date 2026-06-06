<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-title">路口信息管理</div>
      <div class="header-actions">
        <el-input v-model="searchText" placeholder="搜索路口名称/区域" style="width: 240px;" clearable>
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
        <el-button type="primary" @click="openDialog()">
          <el-icon><Plus /></el-icon>新增路口
        </el-button>
      </div>
    </div>

    <el-card>
      <el-table :data="filteredIntersections" stripe>
        <el-table-column prop="name" label="路口名称" min-width="200">
          <template #default="{ row }">
            <span class="name-cell">
              <el-icon><Location /></el-icon>
              {{ row.name }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="area" label="所属区域" width="120" />
        <el-table-column label="坐标" width="200">
          <template #default="{ row }">
            <span class="coord">{{ row.latitude.toFixed(4) }}, {{ row.longitude.toFixed(4) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="lanes" label="车道数" width="100" align="center" />
        <el-table-column label="信号灯类型" width="140" align="center">
          <template #default="{ row }">
            <el-tag :type="signalTypeTag(row.signalType)" effect="light">
              {{ signalTypeLabel(row.signalType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTag(row.status)" effect="dark">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="拥堵等级" width="100" align="center">
          <template #default="{ row }">
            <el-rate v-if="row.status === 'congested'" :model-value="row.congestionLevel || 1" disabled max="3" size="small" />
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="180">
          <template #default="{ row }">
            {{ formatTime(row.lastUpdated) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="viewTiming(row)">配时方案</el-button>
            <el-button size="small" type="primary" link @click="openDialog(row)">编辑</el-button>
            <el-button size="small" type="danger" link @click="handleDelete(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialogVisible" :title="editing ? '编辑路口' : '新增路口'" width="600px">
      <el-form :model="formData" label-width="100px" ref="formRef" :rules="formRules">
        <el-form-item label="路口名称" prop="name">
          <el-input v-model="formData.name" placeholder="请输入路口名称" />
        </el-form-item>
        <el-form-item label="所属区域" prop="area">
          <el-select v-model="formData.area" placeholder="请选择区域" style="width: 100%;">
            <el-option label="东城区" value="东城区" />
            <el-option label="西城区" value="西城区" />
            <el-option label="朝阳区" value="朝阳区" />
            <el-option label="海淀区" value="海淀区" />
            <el-option label="丰台区" value="丰台区" />
          </el-select>
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="纬度" prop="latitude">
              <el-input-number v-model="formData.latitude" :precision="6" :step="0.0001" :min="-90" :max="90" style="width: 100%;" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="经度" prop="longitude">
              <el-input-number v-model="formData.longitude" :precision="6" :step="0.0001" :min="-180" :max="180" style="width: 100%;" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="车道数" prop="lanes">
          <el-input-number v-model="formData.lanes" :min="2" :max="20" />
        </el-form-item>
        <el-form-item label="信号灯类型" prop="signalType">
          <el-radio-group v-model="formData.signalType">
            <el-radio value="fixed">固定配时</el-radio>
            <el-radio value="adaptive">自适应</el-radio>
            <el-radio value="smart">智能协同</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="当前状态" prop="status">
          <el-radio-group v-model="formData.status">
            <el-radio value="normal">正常</el-radio>
            <el-radio value="congested">拥堵</el-radio>
            <el-radio value="fault">故障</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="timingVisible" title="信号灯配时方案" width="700px">
      <div v-if="currentTiming">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="路口">{{ currentTiming.intersectionName }}</el-descriptions-item>
          <el-descriptions-item label="生成时间">{{ formatTime(currentTiming.generatedAt) }}</el-descriptions-item>
          <el-descriptions-item label="周期时长">{{ currentTiming.cycleLength }} 秒</el-descriptions-item>
          <el-descriptions-item label="时段">{{ timeSlotLabel(currentTiming.timeSlot) }}</el-descriptions-item>
          <el-descriptions-item label="公交优先">{{ currentTiming.isBusPriority ? '启用' : '未启用' }}</el-descriptions-item>
          <el-descriptions-item label="紧急车辆">{{ currentTiming.isEmergencyOverride ? '优先通过' : '正常' }}</el-descriptions-item>
        </el-descriptions>
        <el-divider />
        <el-table :data="currentTiming.phases" size="small">
          <el-table-column prop="direction" label="相位方向" />
          <el-table-column prop="greenTime" label="绿灯时长(秒)" align="center" />
          <el-table-column prop="yellowTime" label="黄灯时长(秒)" align="center" />
          <el-table-column prop="redTime" label="红灯时长(秒)" align="center" />
        </el-table>
      </div>
      <div v-else class="empty-timing">
        <el-empty description="暂无配时方案，点击下方按钮生成" />
        <el-button type="primary" @click="generateTiming" style="margin-top: 16px;">生成配时方案</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useIntersectionStore } from '@/stores/intersection'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import type { Intersection } from '@/types'
import dayjs from 'dayjs'
import { Search, Plus, Location } from '@element-plus/icons-vue'

const store = useIntersectionStore()
const router = useRouter()

const searchText = ref('')
const dialogVisible = ref(false)
const timingVisible = ref(false)
const formRef = ref<FormInstance>()
const editing = ref<Intersection | null>(null)
const currentIntersection = ref<Intersection | null>(null)

const formData = reactive({
  name: '',
  area: '',
  latitude: 39.9042,
  longitude: 116.4074,
  lanes: 6,
  signalType: 'smart' as Intersection['signalType'],
  status: 'normal' as Intersection['status']
})

const formRules: FormRules = {
  name: [{ required: true, message: '请输入路口名称', trigger: 'blur' }],
  area: [{ required: true, message: '请选择区域', trigger: 'change' }],
  lanes: [{ required: true, message: '请输入车道数', trigger: 'blur' }]
}

const filteredIntersections = computed(() => {
  if (!searchText.value) return store.intersections
  const kw = searchText.value.toLowerCase()
  return store.intersections.filter(i =>
    i.name.toLowerCase().includes(kw) || i.area.toLowerCase().includes(kw)
  )
})

const currentTiming = computed(() => {
  if (!currentIntersection.value) return null
  return store.getTimingByIntersection(currentIntersection.value.id)
})

function openDialog(row?: Intersection) {
  if (row) {
    editing.value = row
    Object.assign(formData, row)
  } else {
    editing.value = null
    Object.assign(formData, {
      name: '',
      area: '',
      latitude: 39.9042,
      longitude: 116.4074,
      lanes: 6,
      signalType: 'smart',
      status: 'normal'
    })
  }
  dialogVisible.value = true
}

async function handleSubmit() {
  if (!formRef.value) return
  await formRef.value.validate()
  if (editing.value) {
    store.updateIntersection(editing.value.id, formData)
    ElMessage.success('更新成功')
  } else {
    store.addIntersection(formData)
    ElMessage.success('新增成功')
  }
  dialogVisible.value = false
}

async function handleDelete(row: Intersection) {
  try {
    await ElMessageBox.confirm(`确定删除路口「${row.name}」吗？`, '提示', { type: 'warning' })
    store.deleteIntersection(row.id)
    ElMessage.success('删除成功')
  } catch (e) { /* user cancelled */ }
}

function viewTiming(row: Intersection) {
  currentIntersection.value = row
  timingVisible.value = true
}

function generateTiming() {
  if (!currentIntersection.value) return
  store.regenerateTimingForIntersection(currentIntersection.value.id)
  ElMessage.success('配时方案已生成')
}

function signalTypeLabel(t: string) {
  return { fixed: '固定配时', adaptive: '自适应', smart: '智能协同' }[t] || t
}
function signalTypeTag(t: string) {
  return { fixed: 'info', adaptive: '', smart: 'success' }[t] || ''
}
function statusLabel(s: string) {
  return { normal: '正常', congested: '拥堵', fault: '故障' }[s] || s
}
function statusTag(s: string): 'success' | 'warning' | 'danger' {
  return { normal: 'success', congested: 'warning', fault: 'danger' }[s] as any || 'info'
}
function timeSlotLabel(t: string) {
  return { morning_peak: '早高峰', evening_peak: '晚高峰', normal: '平峰', night: '夜间' }[t] || t
}
function formatTime(t: string) {
  return dayjs(t).format('YYYY-MM-DD HH:mm:ss')
}
</script>

<style scoped lang="scss">
.name-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 500;
}
.coord {
  font-family: monospace;
  color: #606266;
  font-size: 12px;
}
.header-actions {
  display: flex;
  gap: 12px;
}
.empty-timing {
  padding: 20px 0;
  text-align: center;
}
</style>
