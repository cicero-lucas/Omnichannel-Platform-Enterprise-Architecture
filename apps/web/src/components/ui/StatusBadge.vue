<template>
  <span
    class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium"
    :class="styles[variant] ?? styles.default"
  >
    <slot />
  </span>
</template>

<script setup lang="ts">
defineProps<{ variant?: string }>()

const styles: Record<string, string> = {
  PENDING:          'bg-yellow-100 text-yellow-800',
  PAYMENT_PENDING:  'bg-orange-100 text-orange-800',
  PAYMENT_APPROVED: 'bg-blue-100 text-blue-800',
  PROCESSING:       'bg-indigo-100 text-indigo-800',
  SHIPPED:          'bg-purple-100 text-purple-800',
  DELIVERED:        'bg-green-100 text-green-800',
  CANCELLED:        'bg-red-100 text-red-800',
  REFUNDED:         'bg-gray-100 text-gray-800',
  BRONZE:           'bg-amber-100 text-amber-800',
  SILVER:           'bg-gray-100 text-gray-700',
  GOLD:             'bg-yellow-100 text-yellow-700',
  DIAMOND:          'bg-cyan-100 text-cyan-700',
  default:          'bg-gray-100 text-gray-700',
}
</script>
