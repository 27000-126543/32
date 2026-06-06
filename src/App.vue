<template>
  <router-view />
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useIntersectionStore } from '@/stores/intersection'
import { useBusStore } from '@/stores/bus'

const intersectionStore = useIntersectionStore()
const busStore = useBusStore()

onMounted(async () => {
  await intersectionStore.loadData()
  await busStore.loadData()

  setInterval(() => {
    intersectionStore.simulateTrafficUpdate()
    busStore.simulateBusUpdate()
  }, 10000)
})
</script>
