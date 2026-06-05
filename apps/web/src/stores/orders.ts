import { defineStore } from 'pinia'
import { ref } from 'vue'
import api from '@/lib/api'

export interface OrderItem {
  productId: string
  sku: string
  name: string
  quantity: number
  unitPrice: number
}

export interface Order {
  id: string
  customerId: string
  channel: string
  status: string
  totalAmount: number
  items: OrderItem[]
  createdAt: string
}

export const useOrderStore = defineStore('orders', () => {
  const orders = ref<Order[]>([])
  const current = ref<Order | null>(null)
  const loading = ref(false)
  const total = ref(0)

  async function fetchOrders(page = 1, limit = 10) {
    loading.value = true
    try {
      const { data } = await api.get('/orders', { params: { page, limit } })
      orders.value = data.data.data
      total.value = data.data.meta.total
    } finally {
      loading.value = false
    }
  }

  async function fetchOrder(id: string) {
    loading.value = true
    try {
      const { data } = await api.get(`/orders/${id}`)
      current.value = data.data
    } finally {
      loading.value = false
    }
  }

  async function cancelOrder(id: string, reason: string) {
    await api.patch(`/orders/${id}/cancel`, { reason })
    await fetchOrders()
  }

  return { orders, current, loading, total, fetchOrders, fetchOrder, cancelOrder }
})
