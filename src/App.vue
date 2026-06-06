<template>
  <router-view />
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useIntersectionStore } from '@/stores/intersection'
import { useBusStore } from '@/stores/bus'
import { useNotificationStore } from '@/stores/notification'

const intersectionStore = useIntersectionStore()
const busStore = useBusStore()
const notificationStore = useNotificationStore()

onMounted(async () => {
  await notificationStore.loadData()
  await intersectionStore.loadData()
  await busStore.loadData()

  setInterval(() => {
    intersectionStore.simulateTrafficUpdate()
    busStore.simulateBusUpdate()
  }, 10000)
})
</script>
