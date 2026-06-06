<template>
  <div class="page-container">
    <div class="page-header">
      <div class="page-title">线路与车辆管理</div>
    </div>

    <el-tabs v-model="activeTab" type="border-card">
      <el-tab-pane label="公交线路" name="routes">
        <div class="tab-header">
          <el-input v-model="routeSearch" placeholder="搜索线路编号/名称" style="width: 280px;" clearable>
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
          <el-button type="primary" @click="openRouteDialog()">
            <el-icon><Plus /></el-icon>新增线路
          </el-button>
        </div>

        <el-row :gutter="16" class="route-grid">
          <el-col :span="8" v-for="route in filteredRoutes" :key="route.id">
            <el-card class="route-card" shadow="hover">
              <div class="route-header">
                <div class="route-badge" :style="{ background: route.color }">
                  {{ route.routeNumber }}
                </div>
                <div class="route-info">
                  <div class="route-name">{{ route.routeName }}</div>
                  <div class="route-hours">运营: {{ route.operatingHours.start }} - {{ route.operatingHours.end }}</div>
                </div>
              </div>
              <div class="route-stations">
                <div class="station" v-for="(s, idx) in route.stations" :key="idx">
                  {{ s }}
                  <el-icon v-if="idx < route.stations.length - 1" class="arrow"><Right /></el-icon>
                </div>
              </div>
              <div class="route-stats">
                <span><el-icon><Van /></el-icon> 车辆: {{ getRouteBusCount(route.id) }}</span>
                <span>间隔: {{ route.baseInterval }}分钟</span>
                <span>站点: {{ route.stations.length }}</span>
              </div>
              <div class="route-actions">
                <el-button size="small" type="primary" link @click="openRouteDialog(route)">编辑</el-button>
                <el-button size="small" type="danger" link @click="deleteRoute(route)">删除</el-button>
              </div>
            </el-card>
          </el-col>
        </el-row>
      </el-tab-pane>

      <el-tab-pane label="公交车辆" name="buses">
        <div class="tab-header">
          <el-select v-model="busRouteFilter" placeholder="全部线路" clearable style="width: 180px;">
            <el-option v-for="r in store.routes" :key="r.id" :label="r.routeNumber + ' ' + r.routeName" :value="r.id" />
          </el-select>
          <el-select v-model="busStatusFilter" placeholder="全部状态" clearable style="width: 150px;">
            <el-option label="运行中" value="running" />
            <el-option label="空闲" value="idle" />
            <el-option label="充电中" value="charging" />
            <el-option label="维修中" value="maintenance" />
          </el-select>
          <el-button type="primary" @click="openBusDialog()">
            <el-icon><Plus /></el-icon>新增车辆
          </el-button>
        </div>

        <el-table :data="filteredBuses" stripe>
          <el-table-column label="车牌号" width="120">
            <template #default="{ row }">
              <span class="plate">{{ row.plateNumber }}</span>
            </template>
          </el-table-column>
          <el-table-column label="车型" prop="vehicleModel" width="130" />
          <el-table-column label="所属线路" width="160">
            <template #default="{ row }">
              <el-tag v-if="getRoute(row.routeId)" :color="getRoute(row.routeId)?.color" effect="dark">
                {{ getRoute(row.routeId)?.routeNumber }}
              </el-tag>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="充电模式" width="110" align="center">
            <template #default="{ row }">
              {{ chargeModeLabel(row.chargeMode) }}
            </template>
          </el-table-column>
          <el-table-column label="电量" width="180">
            <template #default="{ row }">
              <el-progress
                :percentage="row.batteryLevel"
                :color="row.batteryLevel < 30 ? '#f56c6c' : row.batteryLevel < 60 ? '#e6a23c' : '#67c23a'"
                :stroke-width="14"
              />
            </template>
          </el-table-column>
          <el-table-column label="续驶里程" width="110" align="center">
            <template #default="{ row }">
              <span :class="row.currentRange < 80 ? 'status-fault' : ''">
                {{ row.currentRange }}/{{ row.maxRange }}km
              </span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="busStatusTag(row.status)" effect="light" size="small">
                {{ busStatusLabel(row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="晚点" width="100" align="center">
            <template #default="{ row }">
              <span v-if="row.status === 'running'" :class="(row.delayMinutes || 0) > 5 ? 'status-fault' : (row.delayMinutes || 0) > 2 ? 'status-congested' : 'status-normal'">
                {{ row.delayMinutes || 0 > 0 ? '+' : '' }}{{ row.delayMinutes || 0 }}分
              </span>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="当前位置" min-width="180">
            <template #default="{ row }">
              <template v-if="row.status === 'running'">
                <div class="position">
                  <el-icon><Location /></el-icon>
                  <span>{{ row.lastStation || '-' }} → {{ row.nextStation || '-' }}</span>
                </div>
              </template>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button size="small" type="primary" link @click="openBusDialog(row)">编辑</el-button>
              <el-button size="small" type="danger" link @click="deleteBus(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="充电桩" name="charging">
        <el-row :gutter="20">
          <el-col :span="8" v-for="pile in store.chargingPiles" :key="pile.id">
            <el-card class="charging-card" shadow="hover">
              <div class="charging-header">
                <el-icon :size="32" color="#e6a23c"><Lightning /></el-icon>
                <div>
                  <div class="station-name">{{ pile.stationName }}</div>
                  <div class="slots-info">
                    {{ pile.availableSlots }}/{{ pile.totalSlots }} 可用
                  </div>
                </div>
              </div>
              <el-progress
                :percentage="Math.round((pile.occupiedSlots / pile.totalSlots) * 100)"
                :color="pile.availableSlots === 0 ? '#f56c6c' : '#e6a23c'"
                :stroke-width="12"
              />
              <div class="slots">
                <div
                  v-for="i in pile.totalSlots"
                  :key="i"
                  class="slot"
                  :class="{ occupied: i <= pile.occupiedSlots }"
                  :title="i <= pile.occupiedSlots ? '已占用' : '空闲'"
                ></div>
              </div>
            </el-card>
          </el-col>
        </el-row>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="routeDialogVisible" :title="editingRoute ? '编辑线路' : '新增线路'" width="640px">
      <el-form :model="routeForm" label-width="100px" :rules="routeRules" ref="routeFormRef">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="线路编号" prop="routeNumber">
              <el-input v-model="routeForm.routeNumber" placeholder="如：1路、300路" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="线路颜色">
              <el-color-picker v-model="routeForm.color" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="线路名称" prop="routeName">
          <el-input v-model="routeForm.routeName" placeholder="起点-终点" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="运营开始" prop="operatingHours.start">
              <el-time-picker v-model="routeForm.operatingHours.start" format="HH:mm" value-format="HH:mm" style="width: 100%;" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="运营结束" prop="operatingHours.end">
              <el-time-picker v-model="routeForm.operatingHours.end" format="HH:mm" value-format="HH:mm" style="width: 100%;" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="基础间隔(分)" prop="baseInterval">
              <el-input-number v-model="routeForm.baseInterval" :min="2" :max="60" style="width: 100%;" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="站点列表" prop="stations">
          <div class="station-inputs">
            <div v-for="(s, idx) in routeForm.stations" :key="idx" class="station-row">
              <el-input v-model="routeForm.stations[idx]" placeholder="站点名称" />
              <el-button type="danger" circle size="small" :icon="Minus" @click="removeStation(idx)" />
            </div>
            <el-button type="primary" plain @click="addStation">
              <el-icon><Plus /></el-icon>添加站点
            </el-button>
          </div>
        </el-form-item>
        <el-form-item label="途经路口">
          <el-select v-model="routeForm.intersections" multiple collapse-tags style="width: 100%;">
            <el-option v-for="it in intersectionStore.intersections" :key="it.id" :label="it.name" :value="it.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="routeDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitRoute">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="busDialogVisible" :title="editingBus ? '编辑车辆' : '新增车辆'" width="560px">
      <el-form :model="busForm" label-width="100px" :rules="busRules" ref="busFormRef">
        <el-form-item label="车牌号" prop="plateNumber">
          <el-input v-model="busForm.plateNumber" placeholder="如：京A12345" />
        </el-form-item>
        <el-form-item label="车型" prop="vehicleModel">
          <el-input v-model="busForm.vehicleModel" placeholder="如：BYD-K9" />
        </el-form-item>
        <el-form-item label="所属线路" prop="routeId">
          <el-select v-model="busForm.routeId" style="width: 100%;">
            <el-option v-for="r in store.routes" :key="r.id" :label="r.routeNumber + ' ' + r.routeName" :value="r.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="充电模式" prop="chargeMode">
          <el-radio-group v-model="busForm.chargeMode">
            <el-radio value="plug_in">插电充电</el-radio>
            <el-radio value="battery_swap">换电</el-radio>
            <el-radio value="hybrid">混合动力</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="最大里程(km)" prop="maxRange">
              <el-input-number v-model="busForm.maxRange" :min="100" :max="1000" style="width: 100%;" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="当前里程(km)" prop="currentRange">
              <el-input-number v-model="busForm.currentRange" :min="0" :max="busForm.maxRange" style="width: 100%;" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="当前状态" prop="status">
          <el-radio-group v-model="busForm.status">
            <el-radio value="idle">空闲</el-radio>
            <el-radio value="running">运行</el-radio>
            <el-radio value="charging">充电</el-radio>
            <el-radio value="maintenance">维修</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="busDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitBus">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useBusStore } from '@/stores/bus'
import { useIntersectionStore } from '@/stores/intersection'
import type { BusRoute, Bus, ChargeMode, BusStatus } from '@/types'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { Search, Plus, Right, Van, Location, Lightning, Minus } from '@element-plus/icons-vue'

const store = useBusStore()
const intersectionStore = useIntersectionStore()

const activeTab = ref('routes')
const routeSearch = ref('')
const busRouteFilter = ref('')
const busStatusFilter = ref('')

const routeDialogVisible = ref(false)
const busDialogVisible = ref(false)
const routeFormRef = ref<FormInstance>()
const busFormRef = ref<FormInstance>()
const editingRoute = ref<BusRoute | null>(null)
const editingBus = ref<Bus | null>(null)

const routeForm = reactive({
  routeNumber: '',
  routeName: '',
  startStation: '',
  endStation: '',
  stations: ['起点站', '终点站'],
  intersections: [] as string[],
  operatingHours: { start: '06:00', end: '22:00' },
  baseInterval: 10,
  color: '#409eff'
})

const busForm = reactive({
  plateNumber: '',
  vehicleModel: '',
  routeId: '',
  chargeMode: 'plug_in' as ChargeMode,
  maxRange: 300,
  currentRange: 200,
  batteryLevel: 70,
  status: 'idle' as BusStatus
})

const routeRules: FormRules = {
  routeNumber: [{ required: true, message: '请输入线路编号', trigger: 'blur' }],
  routeName: [{ required: true, message: '请输入线路名称', trigger: 'blur' }],
  baseInterval: [{ required: true, message: '请输入基础间隔', trigger: 'blur' }]
}

const busRules: FormRules = {
  plateNumber: [{ required: true, message: '请输入车牌号', trigger: 'blur' }],
  vehicleModel: [{ required: true, message: '请输入车型', trigger: 'blur' }],
  routeId: [{ required: true, message: '请选择线路', trigger: 'change' }]
}

const filteredRoutes = computed(() => {
  if (!routeSearch.value) return store.routes
  const kw = routeSearch.value.toLowerCase()
  return store.routes.filter(r =>
    r.routeNumber.toLowerCase().includes(kw) || r.routeName.toLowerCase().includes(kw)
  )
})

const filteredBuses = computed(() => {
  return store.buses.filter(b => {
    if (busRouteFilter.value && b.routeId !== busRouteFilter.value) return false
    if (busStatusFilter.value && b.status !== busStatusFilter.value) return false
    return true
  })
})

function getRoute(id: string) {
  return store.routes.find(r => r.id === id)
}

function getRouteBusCount(routeId: string) {
  return store.buses.filter(b => b.routeId === routeId).length
}

function openRouteDialog(route?: BusRoute) {
  if (route) {
    editingRoute.value = route
    Object.assign(routeForm, JSON.parse(JSON.stringify(route)))
  } else {
    editingRoute.value = null
    Object.assign(routeForm, {
      routeNumber: '',
      routeName: '',
      startStation: '',
      endStation: '',
      stations: ['起点站', '终点站'],
      intersections: [],
      operatingHours: { start: '06:00', end: '22:00' },
      baseInterval: 10,
      color: '#409eff'
    })
  }
  routeDialogVisible.value = true
}

function addStation() {
  routeForm.stations.push('')
}

function removeStation(idx: number) {
  if (routeForm.stations.length > 2) {
    routeForm.stations.splice(idx, 1)
  }
}

async function submitRoute() {
  if (!routeFormRef.value) return
  await routeFormRef.value.validate()
  if (routeForm.stations.length >= 2) {
    routeForm.startStation = routeForm.stations[0]
    routeForm.endStation = routeForm.stations[routeForm.stations.length - 1]
  }
  if (editingRoute.value) {
    store.updateRoute(editingRoute.value.id, routeForm)
    ElMessage.success('线路更新成功')
  } else {
    store.addRoute(routeForm)
    ElMessage.success('线路新增成功')
  }
  routeDialogVisible.value = false
}

async function deleteRoute(route: BusRoute) {
  try {
    await ElMessageBox.confirm(`确定删除线路「${route.routeNumber} ${route.routeName}」吗？`, '提示', { type: 'warning' })
    store.deleteRoute(route.id)
    ElMessage.success('删除成功')
  } catch (e) { /* noop */ }
}

function openBusDialog(bus?: Bus) {
  if (bus) {
    editingBus.value = bus
    Object.assign(busForm, JSON.parse(JSON.stringify(bus)))
  } else {
    editingBus.value = null
    Object.assign(busForm, {
      plateNumber: '',
      vehicleModel: '',
      routeId: store.routes[0]?.id || '',
      chargeMode: 'plug_in',
      maxRange: 300,
      currentRange: 200,
      batteryLevel: 70,
      status: 'idle'
    })
  }
  busDialogVisible.value = true
}

async function submitBus() {
  if (!busFormRef.value) return
  await busFormRef.value.validate()
  busForm.batteryLevel = Math.round((busForm.currentRange / busForm.maxRange) * 100)
  if (editingBus.value) {
    store.updateBus(editingBus.value.id, busForm)
    ElMessage.success('车辆更新成功')
  } else {
    store.addBus(busForm)
    ElMessage.success('车辆新增成功')
  }
  busDialogVisible.value = false
}

async function deleteBus(bus: Bus) {
  try {
    await ElMessageBox.confirm(`确定删除车辆「${bus.plateNumber}」吗？`, '提示', { type: 'warning' })
    store.deleteBus(bus.id)
    ElMessage.success('删除成功')
  } catch (e) { /* noop */ }
}

function chargeModeLabel(m: string) {
  return { plug_in: '插电充电', battery_swap: '换电模式', hybrid: '混合动力' }[m] || m
}
function busStatusLabel(s: string) {
  return { running: '运行中', idle: '空闲', charging: '充电中', maintenance: '维修中' }[s] || s
}
function busStatusTag(s: string): 'success' | 'info' | 'warning' | 'danger' {
  return { running: 'success', idle: 'info', charging: 'warning', maintenance: 'danger' }[s] as any || 'info'
}
</script>

<style scoped lang="scss">
.tab-header {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.route-grid {
  .route-card {
    margin-bottom: 16px;
    .route-header {
      display: flex;
      gap: 12px;
      align-items: center;
      margin-bottom: 12px;

      .route-badge {
        width: 52px;
        height: 36px;
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-weight: 600;
        font-size: 14px;
      }
      .route-info {
        flex: 1;
        .route-name {
          font-size: 16px;
          font-weight: 600;
          color: #303133;
        }
        .route-hours {
          font-size: 12px;
          color: #909399;
          margin-top: 2px;
        }
      }
    }

    .route-stations {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
      padding: 10px;
      background: #f5f7fa;
      border-radius: 6px;
      margin-bottom: 12px;
      font-size: 12px;
      color: #606266;

      .station {
        display: flex;
        align-items: center;
        gap: 4px;

        .arrow {
          color: #c0c4cc;
        }
      }
    }

    .route-stats {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: #909399;
      margin-bottom: 8px;

      .el-icon {
        margin-right: 2px;
      }
    }

    .route-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      border-top: 1px solid #ebeef5;
      padding-top: 8px;
    }
  }
}

.plate {
  font-family: monospace;
  font-weight: 600;
  color: #303133;
}

.position {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #606266;
}

.charging-card {
  margin-bottom: 16px;

  .charging-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 16px;

    .station-name {
      font-size: 16px;
      font-weight: 600;
      color: #303133;
    }
    .slots-info {
      font-size: 12px;
      color: #909399;
      margin-top: 2px;
    }
  }

  .slots {
    display: flex;
    gap: 6px;
    margin-top: 12px;
    flex-wrap: wrap;

    .slot {
      width: 28px;
      height: 28px;
      background: #67c23a;
      border-radius: 4px;
      cursor: pointer;

      &.occupied {
        background: #f56c6c;
      }
    }
  }
}

.station-inputs {
  .station-row {
    display: flex;
    gap: 8px;
    margin-bottom: 8px;
  }
}
</style>
