import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/lib/api'

export interface CartItem {
  productId: string
  sku: string
  name: string
  quantity: number
  unitPrice: number
}

export interface Cart {
  cartId: string
  items: CartItem[]
  totalAmount: number
  updatedAt: string
}

export const useCartStore = defineStore('cart', () => {
  const cart = ref<Cart | null>(null)
  const loading = ref(false)

  const itemCount = computed(() =>
    cart.value?.items.reduce((sum, i) => sum + i.quantity, 0) ?? 0,
  )

  async function fetchCart() {
    loading.value = true
    try {
      const { data } = await api.get('/cart')
      cart.value = data.data
    } finally {
      loading.value = false
    }
  }

  async function addItem(item: CartItem) {
    const { data } = await api.post('/cart/items', item)
    cart.value = data.data
  }

  async function updateQuantity(sku: string, quantity: number) {
    const { data } = await api.patch(`/cart/items/${sku}`, { quantity })
    cart.value = data.data
  }

  async function removeItem(sku: string) {
    const { data } = await api.delete(`/cart/items/${sku}`)
    cart.value = data.data
  }

  async function clearCart() {
    await api.delete('/cart')
    cart.value = null
  }

  return { cart, loading, itemCount, fetchCart, addItem, updateQuantity, removeItem, clearCart }
})
