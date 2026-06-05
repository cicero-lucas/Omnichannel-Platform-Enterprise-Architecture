import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import api from '@/lib/api'

interface User {
  id: string
  email: string
  name: string
  tier: string
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const accessToken = ref<string | null>(null)

  const isAuthenticated = computed(() => !!accessToken.value)

  async function login(email: string, password: string) {
    const { data } = await api.post('/auth/login', { email, password })
    accessToken.value = data.data.accessToken
    localStorage.setItem('access_token', data.data.accessToken)
    await fetchProfile()
  }

  async function logout() {
    const refreshToken = localStorage.getItem('refresh_token')
    await api.post('/auth/logout', { refreshToken }).catch(() => {})
    accessToken.value = null
    user.value = null
    localStorage.clear()
  }

  async function fetchProfile() {
    const { data } = await api.get('/customers/me')
    user.value = data.data
  }

  function tryRestoreSession() {
    const token = localStorage.getItem('access_token')
    if (token) {
      accessToken.value = token
      fetchProfile().catch(() => logout())
    }
  }

  return { user, accessToken, isAuthenticated, login, logout, tryRestoreSession }
})
