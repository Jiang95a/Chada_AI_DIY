<script setup lang="ts">
import CampusLine from './CampusLine.vue'

defineProps<{ title: string; station: string }>()
</script>

<template>
  <header class="account-banner">
    <div>
      <span>校园夜行线　/　{{ station }}</span>
      <h1>{{ title }}</h1>
      <nav><slot /></nav>
    </div>
    <CampusLine class="banner-art" />
  </header>
</template>

<style>
#app .workspace-content .night-account {
  --surface: #fffaf0;
  --surface-soft: #f7f1e7;
  --surface-warm: #ffdfd2;
  --line: #ded7ca;
  --primary: #182f50;
  --primary-soft: #ffe1d6;
  --brand-400: #bc4936;
  --brand-800: #182f50;
  --ink-soft: #243b58;
  --ink-600: #425772;
  --muted: #526175;
  width: min(1120px, 100%);
  margin: auto;
  padding: clamp(14px, 3vw, 34px);
  color: #182f50;
  font-size: 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.night-account .account-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  overflow: hidden;
  padding: 22px clamp(18px, 3vw, 34px);
  border-radius: 18px;
  background: linear-gradient(110deg, #0c203d, #204267);
  color: #fff9ed;
}
.night-account .account-banner span { color: #ff9a84; letter-spacing: .12em; font-weight: 700; font-size: 13px; }
#app .night-account .account-banner h1 { margin: 6px 0; color: #fff9ed; font-size: clamp(28px, 3vw, 38px); }
.night-account .banner-art { width: min(42%, 310px); margin: -22px 0; align-self: end; border-radius: 16px 16px 0 0; }
.night-account .account-banner nav { display: flex; flex-wrap: wrap; gap: 0 18px; }
.night-account .account-banner a { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; color: inherit; }
.night-account .account-banner a:hover { text-decoration: underline; }
.night-account button:not(:disabled) { cursor: pointer; }
.night-account button:not(:disabled):hover { box-shadow: inset 0 0 0 2px #e67460; }
@media (max-width: 620px) {
  .night-account .banner-art { display: none; }
}
</style>
