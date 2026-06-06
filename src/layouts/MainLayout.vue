<template>
  <el-container class="main-container">
    <el-aside width="220px" class="sidebar">
      <div class="logo">
        <el-icon :size="28" color="#409eff"><DataLine /></el-icon>
        <span class="logo-text">智慧交通调度</span>
      </div>
      <el-menu
        :default-active="activeMenu"
        router
        background-color="#1f2d3d"
        text-color="#bfcbd9"
        active-text-color="#409eff"
        class="menu"
      >
        <el-menu-item v-for="item in menuItems" :key="item.path" :index="item.path">
          <el-icon><component :is="item.icon" /></el-icon>
          <span>{{ item.title }}</span>
        </el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header class="header">
        <div class="header-left">
          <span class="current-title">{{ currentTitle }}</span>
        </div>
        <div class="header-right">
          <el-badge :value="busStore.pendingOrders.length" :hidden="busStore.pendingOrders.length === 0" class="item">
            <el-button type="primary" text @click="$router.push('/workorders')">
              <el-icon><Bell /></el-icon>
              <span style="margin-left: 6px;">待处理工单</span>
            </el-button>
          </el-badge>
          <div class="time">{{ currentTime }}</div>
          <el-dropdown>
            <span class="user-info">
              <el-avatar :size="32" icon="UserFilled" />
              <span class="username">调度管理员</span>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item>个人中心</el-dropdown-item>
                <el-dropdown-item divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>
      <el-main class="main-content">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useBusStore } from '@/stores/bus'
import { DataLine, Bell, UserFilled } from '@element-plus/icons-vue'

const route = useRoute()
const busStore = useBusStore()

const currentTime = ref('')
let timer: number | null = null

const menuItems = [
  { path: '/dashboard', title: '运行总览', icon: 'DataAnalysis' },
  { path: '/map', title: '路网地图', icon: 'Location' },
  { path: '/intersections', title: '路口管理', icon: 'Connection' },
  { path: '/signal-timing', title: '信号配时', icon: 'Timer' },
  { path: '/routes', title: '线路车辆', icon: 'Van' },
  { path: '/drivers', title: '司机管理', icon: 'User' },
  { path: '/scheduling', title: '调度排班', icon: 'Calendar' },
  { path: '/workorders', title: '维修工单', icon: 'Tools' },
  { path: '/statistics', title: '统计报表', icon: 'PieChart' }
]

const activeMenu = computed(() => route.path)
const currentTitle = computed(() => {
  const found = menuItems.find(m => m.path === route.path)
  return found ? found.title : ''
})

function updateTime() {
  const now = new Date()
  currentTime.value = now.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  })
}

onMounted(() => {
  updateTime()
  timer = window.setInterval(updateTime, 1000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<style scoped lang="scss">
.main-container {
  height: 100vh;
  width: 100%;
}

.sidebar {
  background: #1f2d3d;
  display: flex;
  flex-direction: column;
}

.logo {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-bottom: 1px solid #2b3b4f;
  color: #fff;

  .logo-text {
    font-size: 16px;
    font-weight: 600;
    color: #fff;
  }
}

.menu {
  flex: 1;
  border-right: none;
  :deep(.el-menu-item) {
    height: 50px;
    line-height: 50px;
  }
}

.header {
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  height: 60px;
}

.header-left {
  .current-title {
    font-size: 18px;
    font-weight: 600;
    color: #303133;
  }
}

.header-right {
  display: flex;
  align-items: center;
  gap: 20px;

  .time {
    font-size: 14px;
    color: #606266;
    font-family: monospace;
  }

  .user-info {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;

    .username {
      font-size: 14px;
      color: #303133;
    }
  }
}

.main-content {
  padding: 0;
  background: #f5f7fa;
  overflow: auto;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
