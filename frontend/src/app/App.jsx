/**
 * @file app/App.jsx
 * @description Thành phần khung vỏ gốc & Bộ định tuyến URL thực tế (URL History Router & Application Shell).
 *
 * Đồng bộ 2 chiều giữa địa chỉ URL trên trình duyệt (`/`, `/recipes`, `/plan`, `/shopping`, `/cook`,
 * `/family`, `/saved`, `/account`, `/profile`, `/settings`, `/guide`, `/admin`) và màn hình hiển thị:
 * - Hỗ trợ truy cập trực tiếp bằng đường dẫn (VD: gõ thẳng `/guide` hoặc `/settings`), tải lại trang (F5) giữ nguyên trang,
 *   và hỗ trợ nút Quay lại / Tiến tới (`popstate`) của trình duyệt.
 * - Tự động bảo vệ các đường dẫn cần đăng nhập (`PROTECTED`) hoặc quyền quản trị (`ADMIN_PERMS`).
 */
import { Suspense, lazy, useEffect, useState, useCallback } from 'react'
import { ToastProvider } from '@/context/ToastContext'
import { AppProvider } from '@/context/AppContext'
import { AuthProvider, useAuth } from '@/context/AuthContext'
import { getUserScopeId } from '@/utils/userStorage'
import AuthModal from '@/components/auth/AuthModal'
import Topbar from '@/components/layout/Topbar'
import HomePage from '@/pages/HomePage'
import LandingPage from '@/pages/LandingPage'

// Tách chunk theo trang bằng React.lazy để giảm kích thước bundle tải lần đầu
const KitchenChatbot = lazy(() => import('@/components/chat/KitchenChatbot'))
const RecipesPage = lazy(() => import('@/pages/RecipesPage'))
const PlanPage = lazy(() => import('@/pages/PlanPage'))
const ShoppingPage = lazy(() => import('@/pages/ShoppingPage'))
const CookPage = lazy(() => import('@/pages/CookPage'))
const FamilyPage = lazy(() => import('@/pages/FamilyPage'))
const SavedPage = lazy(() => import('@/pages/SavedPage'))
const AccountPage = lazy(() => import('@/pages/AccountPage'))
const ProfilePage = lazy(() => import('@/pages/ProfilePage'))
const MealHistoryPage = lazy(() => import('@/pages/MealHistoryPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))
const GuidePage = lazy(() => import('@/pages/GuidePage'))
const AdminPage = lazy(() => import('@/pages/AdminPage'))

/** Trạng thái chờ gọn nhẹ trong lúc trình duyệt tải chunk trang theo nhu cầu. */
function PageFallback() {
  return (
    <div className="dm-page-loader" role="status" aria-live="polite">
      Đang tải nội dung trang…
    </div>
  )
}

/** Ánh xạ hai chiều giữa mã trang nội bộ và đường dẫn URL chuẩn trên thanh địa chỉ trình duyệt. */
const PAGE_TO_PATH = {
  home: '/',
  recipes: '/recipes',
  plan: '/plan',
  shopping: '/shopping',
  cook: '/cook',
  family: '/family',
  saved: '/saved',
  account: '/account',
  profile: '/profile',
  'meal-history': '/meal-history',
  settings: '/settings',
  guide: '/guide',
  admin: '/admin',
}

const PATH_TO_PAGE = Object.fromEntries(
  Object.entries(PAGE_TO_PATH).map(([pageKey, urlPath]) => [urlPath, pageKey])
)

/**
 * Đọc mã trang (`page`), từ khóa tìm kiếm (`q`), ID món ăn (`recipe`),
 * nguồn mở Vào bếp (`from`: `'explore' | 'plan'`) và ngày thực đơn (`date`) từ `window.location`.
 */
function parseLocationRoute() {
  const cleanPath = (window.location.pathname.replace(/\/+$/, '') || '/').toLowerCase()
  const params = new URLSearchParams(window.location.search)
  const page = PATH_TO_PAGE[cleanPath] || 'home'
  const query = params.get('q') || ''
  const recipeParam = Number(params.get('recipe'))
  const recipeId = Number.isFinite(recipeParam) && recipeParam > 0 ? recipeParam : null
  const cookSource = params.get('from') === 'explore' ? 'explore' : 'plan'
  const rawDate = params.get('date') || ''
  const cookDateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null
  return { page, query, recipeId, cookSource, cookDateKey, cookTriggerKey: 0 }
}

/** Danh sách khóa trang bắt buộc người dùng phải đăng nhập trước khi truy cập. */
const PROTECTED = ['profile', 'meal-history', 'settings', 'admin']

/** Tập quyền tối thiểu để được phép mở trang Quản trị hệ thống (`admin`). */
const ADMIN_PERMS = ['user:manage', 'role:manage', 'permission:manage']

function Shell() {
  const { isAuthenticated, authModal, openAuth, hasPermission } = useAuth()
  const [route, setRoute] = useState(() => parseLocationRoute())

  // Lắng nghe sự kiện nhấn nút Back / Forward trên trình duyệt
  useEffect(() => {
    function handlePopState() {
      setRoute(parseLocationRoute())
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  /**
   * Điều hướng sang trang đích `targetPage` và đồng bộ ngay đường dẫn lên thanh URL bằng History API (`pushState`).
   */
  const navigate = useCallback((targetPage, query = '') => {
    if (PROTECTED.includes(targetPage) && !isAuthenticated) {
      openAuth('login')
      return
    }
    const basePath = PAGE_TO_PATH[targetPage] || '/'
    const qs = new URLSearchParams()
    if (targetPage === 'recipes' && query) qs.set('q', query)
    const nextUrl = qs.toString() ? `${basePath}?${qs.toString()}` : basePath

    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.pushState({}, '', nextUrl)
    }
    setRoute(prev => ({
      page: PAGE_TO_PATH[targetPage] ? targetPage : 'home',
      query: targetPage === 'recipes' ? query : prev.query,
      // Khi nhấn trực tiếp tab Vào bếp -> quay về Thực đơn hôm nay với số người ăn từ Thực đơn
      recipeId: targetPage === 'cook' ? null : prev.recipeId,
      cookSource: targetPage === 'cook' ? 'plan' : prev.cookSource,
      cookDateKey: targetPage === 'cook' ? null : prev.cookDateKey,
      cookTriggerKey: targetPage === 'cook' ? (prev.cookTriggerKey || 0) + 1 : prev.cookTriggerKey || 0,
    }))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [isAuthenticated, openAuth])

  /**
   * Mở trực tiếp chế độ Vào bếp (`/cook?recipe=<id>`) với công thức món ăn tương ứng.
   *
   * @param {number | null} id - ID công thức cần mở.
   * @param {{ source?: 'explore' | 'plan', dateKey?: string | null }} [options] - Ngữ cảnh gọi (Khám phá hay Thực đơn).
   */
  const showRecipe = useCallback((id, options = {}) => {
    const cookSource = options?.source === 'explore' ? 'explore' : 'plan'
    const cookDateKey =
      options?.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(options.dateKey) ? options.dateKey : null

    const qs = new URLSearchParams()
    if (id) qs.set('recipe', String(id))
    if (cookSource === 'explore') qs.set('from', 'explore')
    if (cookDateKey) qs.set('date', cookDateKey)
    const nextUrl = qs.toString() ? `/cook?${qs.toString()}` : '/cook'

    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.pushState({}, '', nextUrl)
    }
    setRoute(prev => ({
      ...prev,
      page: 'cook',
      recipeId: id || null,
      cookSource,
      cookDateKey,
      cookTriggerKey: (prev.cookTriggerKey || 0) + 1,
    }))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  // Nếu người dùng gõ trực tiếp URL trang cần bảo vệ khi chưa đăng nhập -> đưa URL về '/' và bật popup Đăng nhập
  const blocked =
    (PROTECTED.includes(route.page) && !isAuthenticated) ||
    (route.page === 'admin' && !ADMIN_PERMS.some(hasPermission))

  useEffect(() => {
    if (PROTECTED.includes(route.page) && !isAuthenticated) {
      openAuth('login')
    } else if (blocked) {
      window.history.replaceState({}, '', '/')
    } else if (isAuthenticated) {
      // Đồng bộ lại thanh URL khi đã đăng nhập (VD: xóa `/login` hoặc đồng bộ đúng route trang chính)
      const expectedPath = PAGE_TO_PATH[route.page] || '/'
      const currentClean = window.location.pathname.replace(/\/+$/, '') || '/'
      if (currentClean !== expectedPath) {
        window.history.replaceState({}, '', expectedPath)
      }
    }
  }, [route.page, isAuthenticated, blocked, openAuth])

  const current = blocked ? 'home' : route.page

  // Khi khách chưa đăng nhập:
  // - Nếu bấm Đăng nhập / Đăng ký -> chuyển hẳn sang màn hình xác thực toàn trang (không hiển thị Landing Page phía sau)
  // - Nếu chưa mở xác thực -> hiển thị Landing Page giới thiệu
  if (!isAuthenticated) {
    if (authModal) {
      return <AuthModal />
    }
    return <LandingPage />
  }

  return (
    <>
      <div className="app">
        <Topbar
          activePage={current}
          onNavigate={navigate}
        />

        <main className="main">
          <Suspense fallback={<PageFallback />}>
            {current === 'home' && <HomePage onNavigate={navigate} onShowRecipe={showRecipe} />}
            {current === 'recipes' && (
              <RecipesPage onShowRecipe={showRecipe} initialQuery={route.query} key={route.query} />
            )}
            {current === 'plan' && <PlanPage onShowRecipe={showRecipe} onNavigate={navigate} />}
            {current === 'shopping' && <ShoppingPage onShowRecipe={showRecipe} onNavigate={navigate} />}
            {current === 'cook' && (
              <CookPage
                activeRecipeId={route.recipeId}
                cookSource={route.cookSource}
                cookDateKey={route.cookDateKey}
                cookTriggerKey={route.cookTriggerKey}
                onShowRecipe={showRecipe}
                onNavigate={navigate}
              />
            )}
            {current === 'family' && <FamilyPage onShowRecipe={showRecipe} />}
            {current === 'saved' && <SavedPage onShowRecipe={showRecipe} onNavigate={navigate} />}
            {current === 'account' && <AccountPage onNavigate={navigate} />}
            {current === 'profile' && <ProfilePage onNavigate={navigate} />}
            {current === 'meal-history' && <MealHistoryPage onShowRecipe={showRecipe} onNavigate={navigate} />}
            {current === 'settings' && <SettingsPage onNavigate={navigate} />}
            {current === 'guide' && <GuidePage />}
            {current === 'admin' && <AdminPage onShowRecipe={showRecipe} />}
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        <KitchenChatbot activePage={current} onShowRecipe={showRecipe} onNavigate={navigate} />
      </Suspense>
      <AuthModal />
    </>
  )
}

/** Bọc `AppProvider` theo khóa `userScope` để tự động làm sạch toàn bộ state mỗi khi đổi tài khoản hoặc đăng xuất. */
function ScopedAppRoot() {
  const { user } = useAuth()
  const scopeKey = getUserScopeId(user)
  return (
    <AppProvider key={scopeKey}>
      <Shell />
    </AppProvider>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ScopedAppRoot />
      </AuthProvider>
    </ToastProvider>
  )
}
