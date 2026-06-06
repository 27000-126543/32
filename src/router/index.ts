import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    redirect: '/dashboard'
  },
  {
    path: '/',
    component: () => import('@/layouts/MainLayout.vue'),
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/Dashboard.vue'),
        meta: { title: '运行总览', icon: 'DataAnalysis' }
      },
      {
        path: 'map',
        name: 'TrafficMap',
        component: () => import('@/views/TrafficMap.vue'),
        meta: { title: '路网地图', icon: 'Location' }
      },
      {
        path: 'intersections',
        name: 'Intersections',
        component: () => import('@/views/Intersections.vue'),
        meta: { title: '路口管理', icon: 'Connection' }
      },
      {
        path: 'signal-timing',
        name: 'SignalTiming',
        component: () => import('@/views/SignalTiming.vue'),
        meta: { title: '信号配时', icon: 'Timer' }
      },
      {
        path: 'routes',
        name: 'Routes',
        component: () => import('@/views/Routes.vue'),
        meta: { title: '线路车辆', icon: 'Van' }
      },
      {
        path: 'drivers',
        name: 'Drivers',
        component: () => import('@/views/Drivers.vue'),
        meta: { title: '司机管理', icon: 'User' }
      },
      {
        path: 'scheduling',
        name: 'Scheduling',
        component: () => import('@/views/Scheduling.vue'),
        meta: { title: '调度排班', icon: 'Calendar' }
      },
      {
        path: 'workorders',
        name: 'WorkOrders',
        component: () => import('@/views/WorkOrders.vue'),
        meta: { title: '维修工单', icon: 'Tools' }
      },
      {
        path: 'statistics',
        name: 'Statistics',
        component: () => import('@/views/Statistics.vue'),
        meta: { title: '统计报表', icon: 'PieChart' }
      }
    ]
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router
