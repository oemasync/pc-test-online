<template>
  <div
    class="visually-hidden"
    aria-live="polite"
    aria-atomic="true"
  >
    <span
      :key="message.id"
      class="announcer__message"
    >{{ message.text }}</span>
  </div>
</template>

<script setup lang="ts">
import { useAnnouncer } from './announcer'

const { message } = useAnnouncer()
</script>

<style scoped>
/* The host is visually hidden by the global .visually-hidden rule; the live
   region itself must stay in the accessibility tree, so nothing here may set
   display:none or visibility:hidden. */
.announcer__message { display: inline; }
</style>