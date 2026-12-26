<script setup lang="ts">
defineProps<{ scene: 'campus' | 'trace' | 'support' | 'desk' }>()
</script>
<template>
  <svg class="station-art" aria-hidden="true" viewBox="0 0 460 300" fill="none" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient :id="'sky-' + scene" x2="0" y2="1">
        <stop stop-color="#182649" />
        <stop offset="1" :stop-color="scene === 'support' ? '#428990' : '#865374'" />
      </linearGradient>
    </defs>
    <rect width="460" height="300" :fill="`url(#sky-${scene})`" />
    <circle cx="294" cy="133" r="95" :fill="scene === 'support' ? '#ffdb93' : '#ff946d'" />
    <circle cx="294" cy="133" r="111" stroke="#ffefd0" stroke-dasharray="1 6" stroke-width="2" />
    <circle
      v-for="i in 38"
      :key="i"
      :cx="(i * 79) % 460"
      :cy="(i * 37) % 185"
      :r="i % 3 === 0 ? 1.6 : 0.8"
      fill="#fff3d7"
    />
    <path d="M0 178 87 143 165 189 247 162 321 196 460 129V300H0Z" fill="#34446a" />
    <path d="M0 224Q100 189 218 216T460 195V300H0Z" fill="#142241" />
    <path
      v-for="i in 28"
      :key="i"
      :d="`M${(i * 71) % 460} ${232 + ((i * 23) % 68)}h${8 + (i % 5) * 8}`"
      stroke="#ffefcc"
      opacity=".38"
    />
    <g v-if="scene === 'support'">
      <path d="M255 108L20 58V159Z" fill="#fff2bb" opacity=".36" />
      <path d="M228 232L240 112H273L286 232" fill="#ffedc6" />
      <path d="M235 153H277L280 181H232Z M228 96L256 69L284 96Z" fill="#ee644f" />
      <path d="M231 94H281V117H231Z" fill="#172644" />
      <path d="M238 99H274V112H238Z" fill="#ffd96c" />
      <path d="M250 232V207H265V232" fill="#172644" />
    </g>
    <g v-else-if="scene === 'trace'">
      <path d="M36 192L131 108 193 169 270 81 320 153 421 55" stroke="#122440" stroke-width="9" />
      <path
        d="M36 192L131 108 193 169 270 81 320 153 421 55"
        stroke="#fff0ce"
        stroke-width="3"
        stroke-dasharray="6 5"
      />
      <circle
        v-for="([x, y], i) in [
          [36, 192],
          [131, 108],
          [193, 169],
          [270, 81],
          [320, 153],
          [421, 55],
        ]"
        :key="i"
        :cx="x"
        :cy="y"
        r="10"
        fill="#ffe9b1"
        stroke="#122440"
        stroke-width="5"
      />
    </g>
    <g v-else>
      <path d="M0 145L460 22M0 153L460 30" stroke="#101a31" stroke-width="4" />
      <g transform="translate(182 96)">
        <path d="M0 0V35" stroke="#14213d" stroke-width="11" />
        <rect x="-55" y="28" width="110" height="81" rx="17" fill="#fe795b" stroke="#14213d" stroke-width="6" />
        <path
          d="M-44 43h25v32h-25zM-12 43h25v32h-25zM20 43h25v32h-25z"
          fill="#fff1cf"
          stroke="#11213e"
          stroke-width="4"
        />
        <text x="0" y="98" fill="#132340" text-anchor="middle" font-size="14" font-weight="bold">XY • 07</text>
      </g>
    </g>
    <path d="M0 270Q78 208 160 282L190 300H0ZM312 300L460 227V300Z" fill="#0c172c" />
  </svg>
</template>
<style scoped>
.station-art {
  position: absolute;
  right: 0;
  top: 0;
  height: 100%;
  width: 38%;
  pointer-events: none;
  z-index: -1;
  clip-path: polygon(13% 0, 100% 0, 100% 100%, 0 100%);
}
@media (max-width: 820px) {
  .station-art {
    display: block;
    position: relative;
    clip-path: none;
    width: 100%;
    height: 120px;
    border-radius: 12px;
    margin-bottom: 18px;
    z-index: 0;
  }
}
</style>
