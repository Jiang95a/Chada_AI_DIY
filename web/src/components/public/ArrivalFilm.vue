<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
const emit = defineEmits<{ done: [] }>()
const film = ref<HTMLDialogElement>()
let timer: number | undefined
function finish() {
  window.clearTimeout(timer)
  film.value?.close()
  emit('done')
}
onMounted(() => {
  if (!film.value?.showModal) {
    finish()
    return
  }
  film.value.showModal()
  timer = window.setTimeout(finish, 4200)
})
onBeforeUnmount(() => {
  window.clearTimeout(timer)
  film.value?.close()
})
</script>
<template>
  <dialog ref="film" aria-label="云上校园开场" @cancel.prevent="finish">
    <div class="frame">
      <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="arrivalSky" x2="0" y2="1">
            <stop stop-color="#091637" />
            <stop offset=".55" stop-color="#594779" />
            <stop offset="1" stop-color="#ff8762" />
          </linearGradient>
        </defs>
        <rect width="1200" height="700" fill="url(#arrivalSky)" />
        <circle
          v-for="i in 104"
          :key="i"
          :cx="(i * 179) % 1200"
          :cy="(i * i * 79) % 530"
          :r="i % 4 === 0 ? 1.8 : 0.8"
          fill="#ffe7bb"
        />
        <path class="meteor" d="M0 0l220-96" stroke="#fff9d4" stroke-width="3" stroke-linecap="round" />
        <circle class="disc" cx="600" cy="370" r="165" fill="#ffba79" />
        <g class="drift">
          <path d="M-300 446Q-120 305 126 435T500 439Q700 368 980 447T1510 415V750H-300Z" fill="#413b67" />
          <path d="M-240 521Q64 387 340 510T880 480T1510 507V780H-240Z" fill="#202d51" />
        </g>
        <g class="friend">
          <path
            d="M-123 11C-134-76-28-90 32-48Q98-5 132-27Q125-72 165-76Q178-47 156-30Q194-36 199-4Q163 8 144-8C98 90-110 96-123 11Z"
            fill="#4cc4c9"
          />
          <path d="M-123 11Q-36 69 103 20Q6 104-92 48Z" fill="#ffedc6" />
          <path d="M-12 6Q24 6 32 59Q-3 61-12 6" fill="#287994" />
          <circle cx="-80" cy="-12" r="10" fill="#142445" />
          <circle cx="-83" cy="-16" r="3" fill="white" />
          <path d="M-29-72Q-55-28-30 27" stroke="#ff795b" stroke-width="13" fill="none" />
          <path d="M-38-36Q44-75 72-58" stroke="#ff795b" stroke-width="11" fill="none" />
        </g>
        <path d="M-100 610L1400 376" stroke="#0a1631" stroke-width="6" />
        <g class="lift">
          <path d="M0 0v31" stroke="#0a1631" stroke-width="10" />
          <rect x="-58" y="25" width="116" height="86" rx="18" fill="#ff7751" stroke="#0a1631" stroke-width="6" />
          <path fill="#ffe7af" d="M-46 40h26v40h-26zM-13 40h26v40h-26zM20 40h26v40H20z" />
        </g>
      </svg>
      <div class="copy">
        <small>XY　/　AFTER HOURS</small><strong>下课，去云上。</strong><span>屿鲸正在引航　·　七座浮岛</span>
      </div>
    </div>
    <button @click="finish">跳过开场　→</button>
  </dialog>
</template>
<style scoped>
dialog {
  width: 100vw;
  height: 100dvh;
  max-width: none;
  max-height: none;
  inset: 0;
  border: 0;
  padding: 0;
  margin: 0;
  background: #0c142c;
  color: #fff1ce;
  overflow: hidden;
}
dialog::backdrop {
  background: #091631;
}
.frame {
  position: absolute;
  inset: 6vh 0;
  overflow: hidden;
  animation: out 0.7s 3.5s both;
}
svg {
  width: 100%;
  height: 100%;
}
.disc {
  animation: rise 3.5s ease-out both;
}
.meteor {
  animation: trail 1s both;
}
.drift {
  animation: drift 5s both;
}
.friend {
  animation: fly 3s cubic-bezier(0.38, 0.1, 0.58, 1) both;
}
.lift {
  animation: ride 5s linear both;
}
.copy {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  animation: title 1s 1.65s both;
  text-shadow: 0 4px 20px #111932;
}
.copy strong {
  font-size: clamp(36px, 7vw, 110px);
  letter-spacing: -0.04em;
}
.copy small {
  font: 700 14px monospace;
  letter-spacing: 0.24em;
}
button {
  position: absolute;
  bottom: 8vh;
  right: 5%;
  background: #0f2240d9;
  color: #ffedc2;
  padding: 12px 20px;
  border: 1px solid #ffefd577;
  border-radius: 99px;
  cursor: pointer;
}
@keyframes rise {
  from {
    transform: translateY(280px);
  }
}
@keyframes trail {
  from {
    transform: translate(895px, -100px);
  }
  to {
    transform: translate(210px, 240px);
    opacity: 0;
  }
}
@keyframes drift {
  to {
    transform: translateX(-120px);
  }
}
@keyframes fly {
  0% {
    transform: translate(1340px, 364px) rotate(10deg);
  }
  50% {
    transform: translate(608px, 229px) rotate(-5deg);
  }
  100% {
    transform: translate(-240px, 378px) rotate(-19deg);
  }
}
@keyframes ride {
  from {
    transform: translate(246px, 556px);
  }
  to {
    transform: translate(947px, 447px);
  }
}
@keyframes title {
  from {
    opacity: 0;
    transform: translateY(28px);
  }
}
@keyframes out {
  to {
    opacity: 0;
    transform: scale(1.2);
  }
}
</style>
