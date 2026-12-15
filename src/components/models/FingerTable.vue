<script setup lang="ts">
// The finger rules as a table, shared by the article figure and the Lab
import type { readHand } from './hand';
import { FINGER_COLOR, two } from './shared';

defineProps<{ read: ReturnType<typeof readHand> }>();
</script>

<template>
  <table class="well w-full border-collapse overflow-hidden text-sm">
    <caption class="mb-2 text-left font-semibold">Is the tip farther away than the middle joint?</caption>
    <thead class="text-ink-soft">
      <tr class="border-b border-line bg-surface">
        <th scope="col" class="py-2 pl-3 text-left font-medium">Finger</th>
        <th scope="col" class="py-2 text-right font-medium">Tip</th>
        <th scope="col" class="py-2 text-right font-medium">Joint</th>
        <th scope="col" class="py-1.5"><span class="sr-only">Result</span></th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="(f, n) in read.fingers" :key="f.name" class="border-b border-line last:border-0">
        <th scope="row" class="py-2 pl-3 text-left font-semibold">
          <span class="flex items-center gap-2"><i class="size-3 rounded-full" :style="{ background: FINGER_COLOR[n] }"></i>{{ f.name }}</span>
        </th>
        <td class="py-2 text-right font-mono" :class="f.up ? 'text-ink' : 'text-ink-soft'">{{ two(f.tipD) }}</td>
        <td class="py-2 text-right font-mono text-ink-soft">{{ two(f.jointD) }}</td>
        <td class="py-2 pr-3 pl-3 text-right">
          <span class="inline-block w-14 rounded-md px-1.5 py-0.5 text-center text-xs font-semibold"
            :class="f.up ? 'bg-good text-white' : 'bg-surface-2 text-ink-soft'">{{ f.up ? 'up' : 'down' }}</span>
        </td>
      </tr>
    </tbody>
  </table>
</template>
