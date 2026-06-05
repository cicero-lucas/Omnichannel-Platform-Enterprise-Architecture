<template>
  <div class="flex h-screen bg-gray-50">
    <!-- Sidebar -->
    <aside class="w-64 bg-white border-r border-gray-200 flex flex-col">
      <div class="h-16 flex items-center px-6 border-b border-gray-200">
        <span class="text-xl font-bold text-brand-600">🌸 Omnichannel</span>
      </div>

      <nav class="flex-1 px-4 py-6 space-y-1">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
          :class="isActive(item.to)
            ? 'bg-brand-50 text-brand-700'
            : 'text-gray-600 hover:bg-gray-100'"
        >
          <span class="text-lg">{{ item.icon }}</span>
          {{ item.label }}
        </RouterLink>
      </nav>

      <!-- User info -->
      <div class="p-4 border-t border-gray-200">
        <div class="flex items-center gap-3">
          <div class="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center text-brand-700 font-bold text-sm">
            {{ userInitial }}
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium text-gray-900 truncate">{{ auth.user?.name ?? 'Usuário' }}</p>
            <p class="text-xs text-gray-500">{{ auth.user?.tier ?? '' }}</p>
          </div>
          <button @click="handleLogout" class="text-gray-400 hover:text-gray-600 text-sm">
            Sair
          </button>
        </div>
      </div>
    </aside>

    <!-- Main content -->
    <div class="flex-1 flex flex-col overflow-hidden">
      <!-- Header -->
      <header class="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6">
        <h1 class="text-lg font-semibold text-gray-900">{{ pageTitle }}</h1>
        <div class="flex items-center gap-4">
          <!-- Cart badge -->
          <RouterLink to="/cart" class="relative text-gray-500 hover:text-brand-600">
            🛒
            <span
              v-if="cartStore.itemCount > 0"
              class="absolute -top-1 -right-1 w-4 h-4 bg-brand-600 text-white text-xs rounded-full flex items-center justify-center"
            >
              {{ cartStore.itemCount }}
            </span>
          </RouterLink>
        </div>
      </header>

      <!-- Page content -->
      <main class="flex-1 overflow-y-auto p-6">
        <RouterView />
      </main>
    </div>

    <!-- Toast notifications -->
    <ToastContainer />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useCartStore } from '@/stores/cart'
import ToastContainer from '@/components/ui/ToastContainer.vue'

const auth      = useAuthStore()
const cartStore = useCartStore()
const route     = useRoute()
const router    = useRouter()

const navItems = [
  { to: '/',               icon: '📊', label: 'Dashboard'       },
  { to: '/orders',         icon: '📦', label: 'Pedidos'         },
  { to: '/cart',           icon: '🛒', label: 'Carrinho'        },
  { to: '/recommendations',icon: '✨', label: 'Recomendações'   },
]

const pageTitles: Record<string, string> = {
  dashboard:       'Dashboard',
  orders:          'Meus Pedidos',
  'order-detail':  'Detalhe do Pedido',
  cart:            'Carrinho',
  recommendations: 'Recomendações',
}

const pageTitle  = computed(() => pageTitles[route.name as string] ?? '')
const userInitial = computed(() => auth.user?.name?.[0]?.toUpperCase() ?? 'U')

function isActive(path: string) {
  return path === '/' ? route.path === '/' : route.path.startsWith(path)
}

async function handleLogout() {
  await auth.logout()
  router.push('/login')
}
</script>
