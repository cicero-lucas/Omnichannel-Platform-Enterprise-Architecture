import { ref } from 'vue'
import api from '@/lib/api'

export interface Recommendation {
  productId: string
  score: number
  reason: string
}

export function useRecommendations() {
  const recommendations = ref<Recommendation[]>([])
  const loading = ref(false)
  const cached = ref(false)

  async function fetch(customerId: string) {
    loading.value = true
    try {
      // Chama o recommendation-engine Python via API Gateway
      const { data } = await api.get(`/recommendations/${customerId}`)
      recommendations.value = data.recommendations
      cached.value = data.cached
    } finally {
      loading.value = false
    }
  }

  return { recommendations, loading, cached, fetch }
}
