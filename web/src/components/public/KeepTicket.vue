<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSouvenirs, type Souvenir } from '@/services/souvenirs'
const props = defineProps<{ ticket: Omit<Souvenir, 'at'> }>()
const { items, add } = useSouvenirs()
const saved = computed(() => items.value.some((item) => item.id === props.ticket.id))
const error = ref(false)
</script>
<template>
  <div class="keep-ticket">
    <button v-if="!saved" type="button" @click="error = !add(ticket)">＋ 收进手账</button><span v-else>已收藏 ✓</span
    ><RouterLink to="/journal">翻开手账 ↗</RouterLink
    ><small role="status">{{
      error ? '保存失败，请检查浏览器存储空间。' : '仅本机保存标题、时间和入口，不保存图片或回答。'
    }}</small>
  </div>
</template>
<style scoped>
.keep-ticket {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 0;
  font-size: 14px;
}
.keep-ticket button,
.keep-ticket a {
  font: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  padding: 9px 14px;
  color: #162542;
  background: #ffddab;
  border: 1px solid #c99563;
  border-radius: 9px;
  text-decoration: none;
}
.keep-ticket small {
  flex-basis: 100%;
  line-height: 1.6;
}
</style>
