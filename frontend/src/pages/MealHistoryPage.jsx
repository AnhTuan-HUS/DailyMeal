/**
 * @file pages/MealHistoryPage.jsx
 * @description Trang Lịch sử mâm cơm đã nấu (Cooked Meal History Page).
 * Đồng bộ trực tiếp với Backend `GET /api/v1/meal-history` và `DELETE /api/v1/meal-history/{history_id}`.
 * Hiển thị thanh lọc theo tháng/bữa/từ khóa, danh sách các mâm cơm đã chốt hoặc đã qua ngày và trạng thái trống rõ ràng.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Calendar,
  Flame,
  RefreshCw,
  Search,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { useFamilyPlan } from '@/context/FamilyPlanContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { mealHistoryApi } from '@/services'
import { stripDishEmoji } from '@/services/recipesApi'
import { getLocalDateStr } from '@/utils/date'
import {
  buildFallbackDishNutrition,
  computeMacroDistribution,
  fetchTodayNutritionMap,
  sumNutrition,
} from '@/utils/recipeNutrition'

const PAGE_SIZE = 6

const WEEKDAY_NAMES = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
]

const MEAL_TYPE_OPTIONS = [
  { value: 'all', label: 'Loại bữa ăn: Tất cả' },
  { value: 'breakfast', label: 'Bữa sáng' },
  { value: 'lunch', label: 'Bữa trưa' },
  { value: 'dinner', label: 'Bữa tối' },
]

const MEAL_LABELS = {
  breakfast: 'Bữa sáng',
  lunch: 'Bữa trưa',
  dinner: 'Bữa tối',
}

// Thứ tự hiển thị các bữa trong cùng một ngày: Bữa sáng -> Bữa trưa -> Bữa tối
const MEAL_SORT_ORDER = {
  breakfast: 0,
  lunch: 1,
  dinner: 2,
}

/**
 * Phân tích chuỗi thời gian `cooked_at` từ PostgreSQL theo giờ địa phương để không lệch ngày UTC.
 *
 * @param {string | Date} raw - Thời điểm nấu từ API hoặc dữ liệu cục bộ.
 * @returns {Date}
 */
function parseCookedDate(raw) {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? new Date() : raw
  const str = String(raw || '').trim()
  const naiveMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(str)
  if (naiveMatch) {
    return new Date(
      Number(naiveMatch[1]),
      Number(naiveMatch[2]) - 1,
      Number(naiveMatch[3]),
      Number(naiveMatch[4] || 12),
      Number(naiveMatch[5] || 0),
      Number(naiveMatch[6] || 0)
    )
  }
  const parsed = new Date(str)
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed
}

/**
 * Suy luận loại bữa ăn (`breakfast` | `lunch` | `dinner`) dựa theo tên mâm cơm hoặc giờ nấu.
 *
 * @param {string} mealName - Tên bữa ăn lưu trên máy chủ.
 * @param {Date} dateObj - Thời điểm nấu bữa ăn.
 * @returns {'breakfast' | 'lunch' | 'dinner'}
 */
function inferMealKey(mealName, dateObj) {
  const lower = String(mealName || '').toLowerCase()
  if (lower.includes('sáng') || lower.includes('sang')) return 'breakfast'
  if (lower.includes('trưa') || lower.includes('trua')) return 'lunch'
  if (lower.includes('tối') || lower.includes('toi') || lower.includes('chiều')) return 'dinner'
  const hour = dateObj.getHours()
  if (hour < 10) return 'breakfast'
  if (hour < 15) return 'lunch'
  return 'dinner'
}

/**
 * Định dạng nhãn ngày kiểu "Thứ Ba, 05/05/2026", mã ngày `YYYY-MM-DD`, mã tháng `YYYY-MM` và nhãn ngắn `DD/MM`.
 *
 * @param {Date} dateObj - Ngày cần định dạng.
 * @returns {{ dateKey: string, shortDate: string, dateLabel: string, monthKey: string, monthLabel: string, timeLabel: string }}
 */
function formatVietnameseDateMeta(dateObj) {
  const safeDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj
  const dd = String(safeDate.getDate()).padStart(2, '0')
  const mm = String(safeDate.getMonth() + 1).padStart(2, '0')
  const yyyy = safeDate.getFullYear()
  const hh = String(safeDate.getHours()).padStart(2, '0')
  const min = String(safeDate.getMinutes()).padStart(2, '0')
  const weekday = WEEKDAY_NAMES[safeDate.getDay()]
  return {
    dateKey: `${yyyy}-${mm}-${dd}`,
    shortDate: `${dd}/${mm}`,
    dateLabel: `${weekday}, ${dd}/${mm}/${yyyy}`,
    monthKey: `${yyyy}-${mm}`,
    monthLabel: `Tháng ${mm}/${yyyy}`,
    timeLabel: `${hh}:${min}`,
  }
}

/**
 * Chuyển đổi bản ghi `MealHistoryOut` từ Backend sang khuôn hiển thị chuẩn theo bữa Sáng / Trưa / Tối.
 *
 * @param {object} item - Bản ghi từ `mealHistoryApi.list`.
 * @returns {object} Bản ghi đã chuẩn hóa để gom theo ngày & bữa, lọc và hiển thị.
 */
function mapServerRecordToUi(item) {
  const dateObj = parseCookedDate(item.cooked_at)
  const { dateKey, shortDate, dateLabel, monthKey, monthLabel, timeLabel } = formatVietnameseDateMeta(dateObj)
  const mealKey = inferMealKey(item.meal_name, dateObj)
  const dishes = (Array.isArray(item.recipes) ? item.recipes : []).map(r => ({
    id: r.recipe_id || null,
    name: stripDishEmoji(r.recipe_name || 'Món ăn'),
    cookingTime: r.cooking_time || null,
  }))
  const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6
  const totalKcal = Math.round(Number(item.total_kcal) || 0)
  const estimatedCost = Math.round(Number(item.estimated_cost) || 0)

  return {
    id: `srv-${item.history_id}`,
    historyId: item.history_id,
    historyIds: [item.history_id],
    isServerRecord: true,
    mealName: `${MEAL_LABELS[mealKey]} ${shortDate}`,
    dateKey,
    dateObj,
    monthKey,
    monthLabel,
    dateLabel,
    mealKey,
    mealLabel: MEAL_LABELS[mealKey],
    cookedTime: timeLabel,
    tag: isWeekend ? 'Cuối tuần' : 'Đã lưu',
    tagTone: isWeekend ? 'weekend' : 'success',
    dishes,
    totalKcal,
    estimatedCost,
  }
}

/**
 * Chuyển đổi lịch sử cục bộ (dành riêng cho chế độ khách chưa đăng nhập) sang khuôn hiển thị.
 *
 * @param {Array} localHistory - Mảng lịch sử cục bộ từ `FamilyPlanContext`.
 * @param {Array} catalogDishes - Danh mục món ăn để đối chiếu `id`.
 * @returns {Array<object>}
 */
function mapGuestHistoryToUi(localHistory, catalogDishes) {
  if (!Array.isArray(localHistory) || localHistory.length === 0) return []
  return localHistory.map((h, idx) => {
    const rawDate = h?.date
      ? parseCookedDate(h.date)
      : h?.cookedAt
        ? parseCookedDate(h.cookedAt)
        : new Date(Date.now() - (idx + 1) * 86400000)
    const { dateKey, shortDate, dateLabel, monthKey, monthLabel, timeLabel } = formatVietnameseDateMeta(rawDate)
    const mealKey = MEAL_LABELS[h?.mealKey] ? h.mealKey : inferMealKey(h?.mealName, rawDate)
    const dishes = (Array.isArray(h?.dishes) ? h.dishes : []).map(item => {
      const rawName = typeof item === 'string' ? item : item?.name
      const cleanName = stripDishEmoji(rawName || '')
      if (!cleanName) return null
      const matched = catalogDishes.find(
        d => stripDishEmoji(d.name).toLowerCase() === cleanName.toLowerCase()
      )
      return {
        id: (typeof item === 'object' ? item?.id : null) || matched?.id || null,
        name: cleanName,
        cookingTime: matched?.time || null,
      }
    }).filter(Boolean)

    return {
      id: `local-${h?.id || idx}`,
      historyId: null,
      historyIds: [],
      isServerRecord: false,
      mealName: `${MEAL_LABELS[mealKey]} ${shortDate}`,
      dateKey: h?.dateKey || dateKey,
      dateObj: rawDate,
      monthKey,
      monthLabel,
      dateLabel,
      mealKey,
      mealLabel: MEAL_LABELS[mealKey],
      cookedTime: h?.cookedTime || timeLabel,
      tag: 'Lưu tạm',
      tagTone: 'quick',
      dishes,
      totalKcal: Number(h?.totalKcal) || 0,
      estimatedCost: 0,
    }
  })
}

/**
 * Chuẩn hóa danh sách hiển thị theo đúng quy tắc:
 * - Chỉ hiển thị các ngày đã qua 00:00 (`dateKey < todayDateStr`).
 * - Bỏ qua mọi bữa trống không có món ăn.
 * - Gom gọn các bản ghi trùng cùng (ngày, bữa) thành 1 thẻ sạch đẹp (Sáng / Trưa / Tối).
 * - Sắp xếp ngày mới nhất lên đầu, trong cùng ngày hiển thị theo thứ tự Sáng -> Trưa -> Tối.
 *
 * @param {Array<object>} records - Danh sách bản ghi đã ánh xạ.
 * @param {string} todayDateStr - Ngày hiện tại dạng `YYYY-MM-DD`.
 * @returns {Array<object>}
 */
function consolidatePastMealsBySlot(records, todayDateStr) {
  const bySlot = new Map()

  records.forEach(rec => {
    if (!rec?.dateKey || rec.dateKey >= todayDateStr) return
    const validDishes = Array.isArray(rec.dishes) ? rec.dishes.filter(d => d?.name) : []
    if (validDishes.length === 0) return

    const slotKey = `${rec.dateKey}|${rec.mealKey}`
    const existing = bySlot.get(slotKey)
    if (!existing) {
      const seenDishKeys = new Set()
      const uniqueDishes = []
      validDishes.forEach(d => {
        const dk = d.id ? `id:${d.id}` : `name:${d.name.toLowerCase()}`
        if (!seenDishKeys.has(dk)) {
          seenDishKeys.add(dk)
          uniqueDishes.push(d)
        }
      })
      bySlot.set(slotKey, {
        ...rec,
        id: `${rec.isServerRecord ? 'srv' : 'local'}-${slotKey}`,
        historyIds: Array.isArray(rec.historyIds) ? [...rec.historyIds] : rec.historyId ? [rec.historyId] : [],
        dishes: uniqueDishes,
        _seenDishKeys: seenDishKeys,
      })
    } else {
      // Gộp thêm các món không trùng và gom danh sách historyIds để nút Xóa xóa trọn vẹn bữa đó
      validDishes.forEach(d => {
        const dk = d.id ? `id:${d.id}` : `name:${d.name.toLowerCase()}`
        if (!existing._seenDishKeys.has(dk)) {
          existing._seenDishKeys.add(dk)
          existing.dishes.push(d)
        }
      })
      const incomingIds = Array.isArray(rec.historyIds) ? rec.historyIds : rec.historyId ? [rec.historyId] : []
      incomingIds.forEach(hid => {
        if (hid && !existing.historyIds.includes(hid)) existing.historyIds.push(hid)
      })
    }
  })

  return Array.from(bySlot.values())
    .map(item => {
      const { _seenDishKeys, ...clean } = item
      void _seenDishKeys
      return clean
    })
    .sort((a, b) => {
      if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey)
      return (MEAL_SORT_ORDER[a.mealKey] ?? 9) - (MEAL_SORT_ORDER[b.mealKey] ?? 9)
    })
}

/**
 * Trang Lịch sử mâm cơm đã nấu.
 *
 * @param {{ onNavigate?: (page: string) => void, onShowRecipe?: (id: number) => void }} props
 */
export default function MealHistoryPage({ onNavigate, onShowRecipe }) {
  const { catalogDishes, dishCache, registerDishInCache, history } = useFamilyPlan()
  const { isAuthenticated } = useAuth()
  const toast = useToast()

  const [selectedMonth, setSelectedMonth] = useState('all')
  const [selectedMeal, setSelectedMeal] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)

  // Dữ liệu lịch sử thật từ `GET /api/v1/meal-history`, mốc ngày hiện tại sau 00:00 và bản đồ dinh dưỡng thật từng món
  const [todayDateStr, setTodayDateStr] = useState(() => getLocalDateStr(new Date()))
  const [serverRecords, setServerRecords] = useState([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [deletingKey, setDeletingKey] = useState(null)
  const [nutritionByRecipeId, setNutritionByRecipeId] = useState({})

  useEffect(() => {
    const syncToday = () => {
      const latest = getLocalDateStr(new Date())
      setTodayDateStr(prev => (prev === latest ? prev : latest))
    }
    const now = new Date()
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 3)
    const timer = window.setTimeout(syncToday, Math.max(1000, nextMidnight.getTime() - now.getTime()))
    window.addEventListener('focus', syncToday)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', syncToday)
    }
  }, [todayDateStr])

  // Hàm nạp lịch sử thật từ máy chủ
  const loadServerHistory = useCallback(async () => {
    if (!isAuthenticated) {
      setServerRecords([])
      setHistoryError('')
      return
    }
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const { items } = await mealHistoryApi.list({ days: 365, page: 1, limit: 100 })
      setServerRecords(items.map(mapServerRecordToUi))
    } catch {
      setHistoryError('Không thể tải lịch sử mâm cơm từ máy chủ. Vui lòng thử lại sau.')
    } finally {
      setHistoryLoading(false)
    }
  }, [isAuthenticated])

  // Nạp lịch sử khi đăng nhập hoặc khi `FamilyPlanContext` vừa tự động đồng bộ xong ngày đã qua
  useEffect(() => {
    if (!isAuthenticated) return undefined
    let active = true
    Promise.resolve().then(() => {
      if (active) loadServerHistory()
    })
    const handleSynced = () => {
      loadServerHistory()
    }
    window.addEventListener('dm:meal-history-synced', handleSynced)
    return () => {
      active = false
      window.removeEventListener('dm:meal-history-synced', handleSynced)
    }
  }, [isAuthenticated, loadServerHistory])

  // Nguồn dữ liệu cuối cùng: chỉ hiển thị các ngày đã qua 00:00, chia theo Bữa sáng / Trưa / Tối và bỏ bữa trống
  const allRecords = useMemo(() => {
    const source = isAuthenticated
      ? serverRecords
      : mapGuestHistoryToUi(history, catalogDishes)
    return consolidatePastMealsBySlot(source, todayDateStr)
  }, [isAuthenticated, serverRecords, history, catalogDishes, todayDateStr])

  // Danh sách các tháng xuất hiện trong lịch sử thật
  const monthOptions = useMemo(() => {
    const map = new Map()
    allRecords.forEach(r => {
      if (!map.has(r.monthKey)) map.set(r.monthKey, r.monthLabel)
    })
    const opts = Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([value, label]) => ({ value, label }))
    return [{ value: 'all', label: 'Tất cả các tháng' }, ...opts]
  }, [allRecords])

  // Áp dụng bộ lọc tháng, loại bữa ăn và từ khóa tìm món
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return allRecords.filter(r => {
      if (selectedMonth !== 'all' && r.monthKey !== selectedMonth) return false
      if (selectedMeal !== 'all' && r.mealKey !== selectedMeal) return false
      if (q) {
        const hitDish = r.dishes.some(d => d.name.toLowerCase().includes(q))
        const hitMeta =
          r.mealName.toLowerCase().includes(q) ||
          r.dateLabel.toLowerCase().includes(q) ||
          r.mealLabel.toLowerCase().includes(q)
        if (!hitDish && !hitMeta) return false
      }
      return true
    })
  }, [allRecords, selectedMonth, selectedMeal, searchQuery])

  // Phân trang danh sách
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredRecords.slice(start, start + PAGE_SIZE)
  }, [filteredRecords, safePage])

  // Nạp dinh dưỡng thực tế (Carb, Protein, Fat, Fiber, Kcal) từ PostgreSQL cho các món đang hiển thị trên trang
  useEffect(() => {
    const visibleDishes = []
    const seenIds = new Set()
    pageItems.forEach(record => {
      ;(record.dishes || []).forEach(d => {
        const rid = Number(d?.id)
        if (!Number.isInteger(rid) || rid <= 0 || seenIds.has(rid)) return
        seenIds.add(rid)
        const cached = dishCache?.[rid] || catalogDishes.find(c => c.id === rid)
        visibleDishes.push(cached || { id: rid, name: d.name })
      })
    })
    if (visibleDishes.length === 0) return undefined

    let active = true
    fetchTodayNutritionMap(visibleDishes, registerDishInCache)
      .then(map => {
        if (active && map && Object.keys(map).length > 0) {
          setNutritionByRecipeId(prev => ({ ...prev, ...map }))
        }
      })
      .catch(() => {
        // Giữ nguyên dữ liệu dự phòng nếu mạng gián đoạn
      })
    return () => {
      active = false
    }
  }, [pageItems, dishCache, catalogDishes, registerDishInCache])

  /** Mở công thức chi tiết của món ăn khi người dùng bấm vào tên từng món. */
  function handleViewRecipe(dish) {
    if (dish?.id && onShowRecipe) {
      onShowRecipe(dish.id)
      return
    }
    if (onNavigate) onNavigate('recipes')
  }

  /** Xóa toàn bộ bản ghi lịch sử thuộc bữa đó trên Backend (`DELETE /api/v1/meal-history/{history_id}`). */
  async function handleDeleteRecord(record) {
    const targetIds = Array.isArray(record?.historyIds) && record.historyIds.length > 0
      ? record.historyIds
      : record?.historyId
        ? [record.historyId]
        : []
    if (!record?.isServerRecord || targetIds.length === 0) return
    setDeletingKey(record.id)
    try {
      await Promise.all(targetIds.map(hid => mealHistoryApi.remove(hid)))
      const deletedSet = new Set(targetIds)
      setServerRecords(prev => prev.filter(item => !deletedSet.has(item.historyId)))
      toast(`Đã xóa "${record.mealName}" khỏi lịch sử bữa ăn.`)
    } catch {
      toast('Không thể xóa bản ghi lịch sử lúc này. Vui lòng thử lại.')
    } finally {
      setDeletingKey(null)
    }
  }

  return (
    <section id="page-meal-history" className="mh-page">
      {/* Tiêu đề trang gọn gàng */}
      <header className="mh-head">
        <h1 className="mh-title">Lịch sử mâm cơm đã nấu</h1>
      </header>

      {/* Thanh bộ lọc: Chọn tháng · Loại bữa ăn · Tìm kiếm món */}
      <div className="mh-toolbar">
        <div className="mh-filters">
          <label className="mh-select-wrap" aria-label="Lọc theo tháng">
            <Calendar size={15} strokeWidth={2} className="mh-select-ico" aria-hidden="true" />
            <select
              value={selectedMonth}
              onChange={e => {
                setSelectedMonth(e.target.value)
                setPage(1)
              }}
            >
              {monthOptions.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>

          <label className="mh-select-wrap" aria-label="Lọc theo loại bữa ăn">
            <select
              className="is-no-lead-ico"
              value={selectedMeal}
              onChange={e => {
                setSelectedMeal(e.target.value)
                setPage(1)
              }}
            >
              {MEAL_TYPE_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mh-search-wrap">
          <Search size={15} strokeWidth={2} className="mh-search-ico" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={e => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
            placeholder="Tìm món ăn đã nấu..."
            aria-label="Tìm món ăn đã nấu"
          />
          {searchQuery && (
            <button
              type="button"
              className="mh-search-clear"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => {
                setSearchQuery('')
                setPage(1)
              }}
            >
              <X size={13} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>

      {/* Danh sách các thẻ mâm cơm thật từ Backend */}
      <div className="mh-list">
        {historyLoading ? (
          <div className="mh-empty">
            <UtensilsCrossed size={28} strokeWidth={1.6} aria-hidden="true" />
            <strong>Đang tải lịch sử mâm cơm…</strong>
            <p>Vui lòng đợi trong giây lát để đồng bộ dữ liệu từ máy chủ.</p>
          </div>
        ) : historyError ? (
          <div className="mh-empty">
            <UtensilsCrossed size={28} strokeWidth={1.6} aria-hidden="true" />
            <strong>Không thể tải lịch sử</strong>
            <p>{historyError}</p>
            <button type="button" className="mh-btn-outline" onClick={loadServerHistory}>
              <RefreshCw size={14} strokeWidth={2} />
              Thử tải lại
            </button>
          </div>
        ) : pageItems.length === 0 ? (
          <div className="mh-empty">
            <UtensilsCrossed size={28} strokeWidth={1.6} aria-hidden="true" />
            <strong>
              {allRecords.length === 0
                ? 'Bạn chưa có lịch sử mâm cơm nào'
                : 'Không tìm thấy mâm cơm phù hợp'}
            </strong>
            <p>
              {allRecords.length === 0
                ? 'Thực đơn bạn lên trong ngày sẽ tự động được lưu theo từng bữa Sáng, Trưa, Tối sau 00:00 (các bữa trống sẽ không được lưu).'
                : 'Thử chọn tháng khác hoặc xóa từ khóa tìm kiếm để xem lại các mâm cơm đã nấu.'}
            </p>
            {allRecords.length === 0 ? (
              <button
                type="button"
                className="mh-btn-outline"
                onClick={() => onNavigate && onNavigate('plan')}
              >
                Lên thực đơn tuần ngay
              </button>
            ) : (
              <button
                type="button"
                className="mh-btn-outline"
                onClick={() => {
                  setSelectedMonth('all')
                  setSelectedMeal('all')
                  setSearchQuery('')
                  setPage(1)
                }}
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        ) : (
          pageItems.map(record => {
            // Tính tổng dinh dưỡng thực tế của tất cả món trong bữa ăn
            const dishNutritions = (record.dishes || []).map(d => {
              const rid = Number(d?.id)
              if (rid && nutritionByRecipeId[rid]) return nutritionByRecipeId[rid]
              const cached = rid ? dishCache?.[rid] || catalogDishes.find(c => c.id === rid) : null
              return buildFallbackDishNutrition(cached || d)
            })
            const mealNut = sumNutrition(dishNutritions)
            const macros = computeMacroDistribution(mealNut)
            const totalKcal = mealNut.kcal > 0 ? Math.round(mealNut.kcal) : Math.round(record.totalKcal || 0)

            return (
              <article key={record.id} className="mh-card">
                {/* Hàng 1: Ngày & tên bữa ăn + tổng kcal */}
                <div className="mh-card-top">
                  <div className="mh-card-meta">
                    <strong>{record.dateLabel}</strong>
                    <span className="mh-dot" aria-hidden="true">•</span>
                    <span>{record.mealName || record.mealLabel}</span>
                  </div>
                  {totalKcal > 0 && (
                    <span className="mh-kcal-pill">
                      <Flame size={13} strokeWidth={2.2} aria-hidden="true" />
                      <span>{totalKcal.toLocaleString('vi-VN')} kcal</span>
                    </span>
                  )}
                </div>

                {/* Hàng 2: Danh sách các món ăn trải ngang trọn chiều rộng (giống Hình 2) */}
                <div className="mh-dish-chips">
                  {record.dishes.map((dish, idx) => (
                    <button
                      key={`${record.id}-d-${idx}`}
                      type="button"
                      className="mh-dish-chip"
                      onClick={() => handleViewRecipe(dish)}
                      title={`Xem công thức ${dish.name}`}
                    >
                      {dish.name}
                    </button>
                  ))}
                </div>

                {/* Hàng 3: 4 nhóm dinh dưỡng của bữa ăn (giống Hình 3) + nút Xóa gọn bên phải */}
                <div className="mh-card-foot">
                  <div className="mh-macro-grid" aria-label="Thành phần dinh dưỡng bữa ăn">
                    {macros.map(m => (
                      <div key={m.key} className="mh-macro-item">
                        <span className="mh-macro-label">
                          <i className="mh-macro-dot" style={{ backgroundColor: m.color }} aria-hidden="true" />
                          <span>{m.label}</span>
                        </span>
                        <strong className="mh-macro-pct">{m.pct}%</strong>
                        <span className="mh-macro-gram">{m.grams} g</span>
                      </div>
                    ))}
                  </div>

                  {record.isServerRecord && (
                    <div className="mh-card-actions">
                      <button
                        type="button"
                        className="mh-btn-outline mh-btn-danger"
                        disabled={deletingKey === record.id}
                        onClick={() => handleDeleteRecord(record)}
                        aria-label={`Xóa ${record.mealName}`}
                        title="Xóa bản ghi lịch sử này"
                      >
                        <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
                        <span>{deletingKey === record.id ? 'Đang xóa…' : 'Xóa'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            )
          })
        )}
      </div>

      {/* Phân trang */}
      {filteredRecords.length > PAGE_SIZE && (
        <nav className="mh-pagination" aria-label="Phân trang lịch sử mâm cơm">
          <button
            type="button"
            className="mh-page-nav"
            disabled={safePage <= 1}
            onClick={() => setPage(p => Math.max(1, p - 1))}
            aria-label="Trang trước"
          >
            &lt;
          </button>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(num => (
            <button
              key={num}
              type="button"
              className={`mh-page-num${safePage === num ? ' is-active' : ''}`}
              onClick={() => setPage(num)}
              aria-current={safePage === num ? 'page' : undefined}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            className="mh-page-nav"
            disabled={safePage >= totalPages}
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            aria-label="Trang sau"
          >
            &gt;
          </button>
        </nav>
      )}
    </section>
  )
}
