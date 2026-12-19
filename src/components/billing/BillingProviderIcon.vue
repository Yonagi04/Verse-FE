<script setup lang="ts">
import { computed } from 'vue'
import { AlipaySquareFilled, CreditCardOutlined } from '@ant-design/icons-vue'
import type { BillingProviderType } from '@/types/billing'

const props = withDefaults(defineProps<{
  provider: BillingProviderType | string
  size?: number
}>(), {
  size: 18,
})

const normalizedProvider = computed(() => props.provider.trim().toUpperCase())
</script>

<template>
  <span
    class="billing-provider-icon"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${size}px` }"
    aria-hidden="true"
  >
    <AlipaySquareFilled
      v-if="normalizedProvider === 'ALIPAY'"
      class="provider-alipay"
    />
    <svg
      v-else-if="normalizedProvider === 'STRIPE'"
      :width="size"
      :height="size"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="1.28" y="1.28" width="21.44" height="21.44" rx="2" fill="#635BFF" />
      <path
        transform="translate(5.1 5.1) scale(0.575)"
        fill="#FFFFFF"
        d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409c0-.831.683-1.305 1.901-1.305c2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0C9.667 0 7.589.654 6.104 1.872C4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219c2.585.92 3.445 1.574 3.445 2.583c0 .98-.84 1.545-2.354 1.545c-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813c1.664-1.305 2.525-3.236 2.525-5.732c0-4.128-2.524-5.851-6.594-7.305z"
      />
    </svg>
    <CreditCardOutlined v-else class="provider-fallback" />
  </span>
</template>

<style lang="scss" scoped>
.billing-provider-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 1;
}

.provider-alipay {
  color: #1677ff;
}

.provider-fallback {
  color: $color-text-secondary;
}
</style>
