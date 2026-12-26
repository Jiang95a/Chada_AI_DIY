<script setup lang="ts">
import { RouterLink } from 'vue-router'
import CampusLine from './CampusLine.vue'

defineProps<{ title: string; description: string }>()
</script>

<template>
  <main class="auth-page night-pass">
    <aside class="night-platform">
      <p>心屿同行　/　校园夜行线</p>
      <strong>下课以后，<br />在心屿见。</strong>
      <CampusLine />
    </aside>
    <section class="auth-shell night-ticket">
      <header>心屿同行 <span>校园夜行线　/　账号站</span></header>
      <h1>{{ title }}</h1>
      <p class="auth-copy">{{ description }}</p>
      <slot />
      <nav class="ticket-links" aria-label="免登录入口">
        <RouterLink to="/">← 返回首页</RouterLink>
        <RouterLink to="/experience">免登录体验沙盘 ↗</RouterLink>
      </nav>
    </section>
  </main>
</template>

<style>
#app .auth-page.night-pass {
  --brand-400: #b34a3d;
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(360px, 465px);
  align-items: center;
  gap: clamp(32px, 6vw, 96px);
  padding: 40px max(5%, calc((100% - 1100px) / 2));
  min-height: 100vh;
  min-height: 100svh;
  color: #152b48;
  background: radial-gradient(ellipse at 25% 45%, #234468, transparent 55%), #0c203d;
}
.night-platform { color: #fff6df; }
.night-platform p { margin: 0 0 24px; color: #ffa18c; font-size: 16px; letter-spacing: .13em; }
.night-platform strong { font: 700 clamp(42px, 5vw, 74px)/1.28 'Songti SC', SimSun, serif; }
.night-platform svg { display: block; width: 100%; margin-top: 12px; border-radius: 14px; }
#app .auth-shell.night-ticket {
  width: 100%;
  min-width: 0;
  padding: clamp(24px, 3.4vw, 44px);
  border: 0;
  border-radius: 20px;
  background: #fff9ed;
  box-shadow: 0 22px 70px #040e2066;
  overflow-wrap: anywhere;
}
.night-ticket header, .ticket-links, .night-ticket .auth-links {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.night-ticket header { font-weight: 800; padding-bottom: 18px; border-bottom: 1px dashed #c6bbaa; }
.night-ticket header span { color: #a63e31; font-size: 12px; letter-spacing: .08em; }
.night-ticket h1 { margin: 24px 0 8px; color: #152b48; font-size: clamp(28px, 3vw, 36px); line-height: 1.25; }
.night-ticket .auth-copy, .night-ticket .auth-hint { margin: 0; color: #526075; line-height: 1.7; font-size: 14px; }
.night-ticket .auth-copy { margin-bottom: 24px; }
.night-ticket :is(.auth-form, .forgot-result, .reset-result) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.night-ticket .auth-field { display: grid; gap: 7px; font-weight: 650; }
#app .night-ticket .auth-field input {
  min-width: 0;
  width: 100%;
  height: 48px;
  padding: 0 12px;
  border: 1px solid #b9b7ae;
  border-radius: 9px;
  color: #152b48;
  background: #fffef9;
  font-size: 16px;
  font-weight: 400;
}
.night-ticket .auth-password-field { position: relative; min-width: 0; }
#app .night-ticket .auth-password-field input { padding-right: 48px; }
.night-ticket .auth-password-toggle {
  position: absolute;
  inset: 0 0 0 auto;
  display: grid;
  place-items: center;
  width: 46px;
  border: 0;
  color: #364a65;
  background: transparent;
}
.night-ticket .auth-actions { display: grid; gap: 10px; grid-template-columns: 1.3fr 1fr; }
.night-ticket button { cursor: pointer; }
.night-ticket :is(.auth-submit, .auth-secondary) {
  display: grid;
  place-items: center;
  border: 1px solid #152b48;
  color: #fff9ed;
  background: #152b48;
  text-decoration: none;
  font-weight: 700;
}
.night-ticket .auth-secondary { background: transparent; color: #152b48; }
.night-ticket :is(.auth-submit, .auth-secondary):not(:disabled):hover { color: #152b48; background: #ff957c; }
.night-ticket button:disabled { cursor: not-allowed; opacity: .65; }
.night-ticket :is(.auth-forgot, .auth-links) { margin-top: 6px; text-align: end; }
.night-ticket :is(.auth-link, .ticket-links a) {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #973f34;
  font-weight: 600;
  font-size: 14px;
}
.ticket-links { margin-top: 16px; padding-top: 10px; border-top: 1px dashed #c6bbaa; }
.night-ticket .ticket-links a { color: #243d5d; }
.night-ticket a:hover, .night-ticket .auth-link:hover { text-decoration: underline; }
.night-ticket .auth-rules { display: flex; flex-wrap: wrap; gap: 12px; padding: 0; margin: 0; list-style: none; }
.night-ticket :is(.auth-rules, .auth-strength) { color: #566377; font-size: 13px; }
.night-ticket li.is-pass::before { content: '✓ '; }
.night-ticket .auth-strength-bars { display: flex; gap: 4px; margin-top: 6px; }
.night-ticket .auth-strength-bars i { flex: 1; height: 4px; background: #ddd7cc; }
.night-ticket .auth-strength-bars .is-pass { background: #b34a3d; }
.night-ticket :is(.auth-error, .auth-success) { margin: 0; padding: 12px; border-radius: 8px; font-size: 14px; line-height: 1.6; }
.night-ticket .auth-error { color: #8e3026; background: #ffe2d9; }
.night-ticket .auth-success { color: #152b48; background: #e3ebf0; }
@media (max-width: 800px) {
  #app .auth-page.night-pass { grid-template-columns: minmax(0, 465px); justify-content: center; align-content: center; gap: 0; padding: 14px; }
  .night-platform { position: relative; height: 104px; overflow: hidden; }
  .night-platform p { display: none; }
  .night-platform strong { position: absolute; left: 6px; bottom: 22px; font-size: 23px; }
  .night-platform svg { position: absolute; width: min(56%, 200px); bottom: 0; right: 0; }
  #app .auth-shell.night-ticket { padding: 22px 18px 14px; }
  .night-ticket h1 { margin-top: 18px; }
}
</style>
