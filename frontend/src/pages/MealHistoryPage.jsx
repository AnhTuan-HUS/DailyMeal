/**
 * @file pages/MealHistoryPage.jsx
 * @description Trang Lịch sử mâm cơm đã nấu (Cooked Meal History Page).
 * Hiển thị danh sách các mâm cơm gia đình đã thực hiện theo ngày và bữa ăn (không hiển thị đánh giá sao),
 * hỗ trợ lọc theo tháng, loại bữa ăn, tìm kiếm nhanh theo tên món, thống kê 2 thẻ tổng quan
 * (Mâm cơm đã chốt, Món ăn yêu thích nhất), phân trang và 2 thao tác nhanh:
 * "Nấu lại mâm này" & "Xem công thức chi tiết".
 */
import { useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  Calendar,
  CalendarCheck2,
  ChevronDown,
  Eye,
  Flame,
  Heart,
  RefreshCw,
  Search,
  UtensilsCrossed,
  Wallet,
  X,
} from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { reportsApi } from '@/services'
import { stripDishEmoji } from '@/services/recipesApi'

const PAGE_SIZE = 5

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

/**
 * Mẫu khung các mâm cơm Việt quen thuộc (ngày tương đối, loại bữa, giờ nấu, nhãn trạng thái).
 * Mỗi món sẽ được ánh xạ sang công thức thực tế trong `catalogDishes` (nếu có) để xem chi tiết & nấu lại mượt mà.
 */
const MEAL_TEMPLATES = [
  {
    daysAgo: 1,
    mealKey: 'dinner',
    cookedTime: '18:45',
    tag: 'Thành công',
    tagTone: 'success',
    fallbackDishes: ['Thịt kho tàu trứng cút', 'Canh chua cá lóc', 'Rau muống xào tỏi'],
    fallbackKcal: 1250,
  },
  {
    daysAgo: 2,
    mealKey: 'lunch',
    cookedTime: '12:15',
    tag: 'Cuối tuần',
    tagTone: 'weekend',
    fallbackDishes: ['Lẩu riêu cua bắp bò sườn sụn', 'Rau lẩu tổng hợp'],
    fallbackKcal: 1850,
  },
  {
    daysAgo: 3,
    mealKey: 'dinner',
    cookedTime: '19:00',
    tag: 'Thành công',
    tagTone: 'success',
    fallbackDishes: ['Cá lóc kho tộ', 'Canh bí xanh thịt băm', 'Cải ngọt luộc'],
    fallbackKcal: 1180,
  },
  {
    daysAgo: 4,
    mealKey: 'dinner',
    cookedTime: '18:30',
    tag: 'Nhanh gọn',
    tagTone: 'quick',
    fallbackDishes: ['Gà rang gừng', 'Canh rau ngót thịt băm', 'Đậu hũ rán giòn'],
    fallbackKcal: 1200,
  },
  {
    daysAgo: 5,
    mealKey: 'lunch',
    cookedTime: '11:55',
    tag: 'Thành công',
    tagTone: 'success',
    fallbackDishes: ['Sườn xào chua ngọt', 'Canh mướp mồng tơi', 'Cà pháo muối xổi'],
    fallbackKcal: 1320,
  },
  {
    daysAgo: 6,
    mealKey: 'dinner',
    cookedTime: '18:40',
    tag: 'Nhanh gọn',
    tagTone: 'quick',
    fallbackDishes: ['Trứng chiên thịt băm', 'Canh cải cúc nấu tôm', 'Đậu đũa xào tỏi'],
    fallbackKcal: 1090,
  },
  {
    daysAgo: 8,
    mealKey: 'lunch',
    cookedTime: '12:20',
    tag: 'Cuối tuần',
    tagTone: 'weekend',
    fallbackDishes: ['Bún chả Hà Nội', 'Nem rán giòn', 'Rau sống tổng hợp'],
    fallbackKcal: 1640,
  },
  {
    daysAgo: 10,
    mealKey: 'dinner',
    cookedTime: '19:10',
    tag: 'Thành công',
    tagTone: 'success',
    fallbackDishes: ['Thịt kho tàu trứng cút', 'Canh chua cá lóc', 'Dưa cải muối'],
    fallbackKcal: 1290,
  },
  {
    daysAgo: 12,
    mealKey: 'breakfast',
    cookedTime: '07:15',
    tag: 'Nhanh gọn',
    tagTone: 'quick',
    fallbackDishes: ['Phở bò tái chín', 'Quẩy nóng giòn'],
    fallbackKcal: 780,
  },
  {
    daysAgo: 15,
    mealKey: 'dinner',
    cookedTime: '18:50',
    tag: 'Thành công',
    tagTone: 'success',
    fallbackDishes: ['Tôm rim mặn ngọt', 'Canh bí đỏ nấu xương', 'Bắp cải luộc chấm trứng'],
    fallbackKcal: 1210,
  },
  {
    daysAgo: 19,
    mealKey: 'lunch',
    cookedTime: '12:05',
    tag: 'Nhanh gọn',
    tagTone: 'quick',
    fallbackDishes: ['Cá thu sốt cà chua', 'Canh rau dền tôm khô', 'Rau muống xào tỏi'],
    fallbackKcal: 1160,
  },
  {
    daysAgo: 34,
    mealKey: 'dinner',
    cookedTime: '18:35',
    tag: 'Thành công',
    tagTone: 'success',
    fallbackDishes: ['Bò xào bông cải xanh', 'Canh chua cá lóc', 'Đậu phụ sốt cà chua'],
    fallbackKcal: 1240,
  },
]

/** Chuẩn hóa chuỗi tiếng Việt để tìm kiếm không phân biệt dấu và hoa thường. */
function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim()
}

/** Định dạng ngày kiểu Việt Nam: `Thứ Hai, 07/12/2026`. */
function formatVietnameseDate(dateObj) {
  const weekday = WEEKDAY_NAMES[dateObj.getDay()]
  const dd = String(dateObj.getDate()).padStart(2, '0')
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0')
  const yyyy = dateObj.getFullYear()
  return `${weekday}, ${dd}/${mm}/${yyyy}`
}

/** Tạo khóa tháng `MM/YYYY` từ đối tượng `Date`. */
function getMonthKey(dateObj) {
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0')
  return `${mm}/${dateObj.getFullYear()}`
}

/** Tìm công thức phù hợp nhất trong `catalogDishes` theo tên gần đúng hoặc dự phòng theo chỉ số. */
function findMatchingCatalogDish(name, catalogDishes, fallbackIdx) {
  if (!Array.isArray(catalogDishes) || catalogDishes.length === 0) return null
  const needle = normalizeText(name)
  const exact = catalogDishes.find(d => normalizeText(stripDishEmoji(d.name)) === needle)
  if (exact) return exact
  const keywords = needle.split(/\s+/).filter(w => w.length >= 2)
  const partial = catalogDishes.find(d => {
    const hay = normalizeText(stripDishEmoji(d.name))
    return keywords.some(kw => hay.includes(kw))
  })
  return partial || catalogDishes[fallbackIdx % catalogDishes.length] || null
}

/**
 * Trang Lịch sử mâm cơm đã nấu: lọc theo tháng / loại bữa / tìm kiếm, 2 thẻ thống kê (không đánh giá sao),
 * danh sách mâm cơm đã thực hiện với nút Nấu lại mâm này & Xem công thức chi tiết, kèm phân trang.
 *
 * @param {object} props
 * @param {(recipeId: number) => void} props.onShowRecipe - Mở công thức chi tiết trong màn Vào bếp.
 * @param {(page: string) => void} props.onNavigate - Chuyển trang sang Thực đơn / Vào bếp.
 * @returns {JSX.Element}
 */
export default function MealHistoryPage({ onShowRecipe, onNavigate }) {
  const { catalogDishes = [], history = [], members = [], setWeekMeal } = useApp()
  const { isAuthenticated } = useAuth()
  const toast = useToast()

  // Khởi tạo mốc thời gian trong lazy initializer của useState để giữ hàm render thuần khiết
  const [now] = useState(() => new Date())
  const currentMonthKey = useMemo(() => getMonthKey(now), [now])

  const [selectedMonth, setSelectedMonth] = useState('all')
  const [selectedMeal, setSelectedMeal] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [page, setPage] = useState(1)

  // Báo cáo thống kê dinh dưỡng & chi phí thực tế từ Backend (`GET /api/v1/reports/nutrition`)
  const [reportDays, setReportDays] = useState(30)
  const [reportState, setReportState] = useState({ key: '', data: null })
  const personCount = Math.max(1, Math.min(20, members?.length || 1))
  const reportKey = isAuthenticated ? `${reportDays}:${personCount}` : ''
  const nutritionReport = isAuthenticated ? reportState.data : null
  const reportLoading = Boolean(isAuthenticated && reportState.key !== reportKey)

  useEffect(() => {
    if (!isAuthenticated) return undefined
    let active = true
    reportsApi
      .getNutritionReport({ days: reportDays, person_count: personCount })
      .then(data => {
        if (active) setReportState({ key: reportKey, data })
      })
      .catch(() => {
        if (active) setReportState({ key: reportKey, data: null })
      })
    return () => {
      active = false
    }
  }, [isAuthenticated, reportDays, personCount, reportKey])

  // Kết hợp nhật ký đã đánh dấu `cooked` trong AppContext với danh sách mâm cơm hoàn chỉnh từ kho món thực tế
  const mealRecords = useMemo(() => {
    const records = []
    const usedDays = new Set()

    // 1. Ưu tiên đưa các bữa người dùng đã chốt / đánh dấu "Đã nấu" lên đầu
    history
      .filter(entry => entry.status === 'cooked')
      .forEach((entry, idx) => {
        const daysAgo = entry.daysAgo !== undefined ? Number(entry.daysAgo) : idx + 1
        usedDays.add(daysAgo)
        const d = entry.cookedAt ? new Date(entry.cookedAt) : new Date(now)
        if (!entry.cookedAt) d.setDate(now.getDate() - daysAgo)

        let dishes = []
        if (Array.isArray(entry.dishes) && entry.dishes.length > 0) {
          dishes = entry.dishes.map(item => ({
            id: item.id ?? null,
            name: stripDishEmoji(item.name),
            kcal: Number(item.kcal) || 380,
          }))
        } else {
          const mainDish = catalogDishes.find(item => item.id === entry.dishId) || catalogDishes[idx % Math.max(1, catalogDishes.length)]
          const sideDishA = catalogDishes[(idx + 2) % Math.max(1, catalogDishes.length)]
          const sideDishB = catalogDishes[(idx + 5) % Math.max(1, catalogDishes.length)]
          dishes = [mainDish, sideDishA, sideDishB]
            .filter(Boolean)
            .filter((item, i, arr) => arr.findIndex(x => x.id === item.id) === i)
            .map(item => ({
              id: item.id,
              name: stripDishEmoji(item.name),
              kcal: Number(item.kcal) || 390,
            }))
        }

        if (dishes.length === 0) return
        const totalKcal = Number(entry.totalKcal) || dishes.reduce((sum, item) => sum + item.kcal, 0)
        const isWeekend = d.getDay() === 0 || d.getDay() === 6
        records.push({
          id: entry.id || `cooked-${daysAgo}-${entry.dishId}-${idx}`,
          dateObj: d,
          dateLabel: formatVietnameseDate(d),
          monthKey: getMonthKey(d),
          daysAgo,
          mealKey: entry.mealKey || (isWeekend ? 'lunch' : 'dinner'),
          cookedTime: entry.cookedTime || (isWeekend ? '12:15' : '18:45'),
          tag: entry.tag || (isWeekend ? 'Cuối tuần' : 'Thành công'),
          tagTone: isWeekend ? 'weekend' : 'success',
          totalKcal,
          dishes,
        })
      })

    // 2. Bổ sung các mâm cơm đầy đủ từ khung mẫu (liên kết ID món thật trong kho công thức)
    MEAL_TEMPLATES.forEach((tpl, idx) => {
      if (usedDays.has(tpl.daysAgo)) return
      const d = new Date(now)
      d.setDate(now.getDate() - tpl.daysAgo)

      const dishes = tpl.fallbackDishes.map((dishName, dIdx) => {
        const matched = findMatchingCatalogDish(dishName, catalogDishes, idx * 3 + dIdx)
        return {
          id: matched?.id ?? null,
          name: dishName,
          kcal: Number(matched?.kcal) || Math.round(tpl.fallbackKcal / tpl.fallbackDishes.length),
        }
      })

      records.push({
        id: `tpl-${tpl.daysAgo}-${tpl.mealKey}`,
        dateObj: d,
        dateLabel: formatVietnameseDate(d),
        monthKey: getMonthKey(d),
        daysAgo: tpl.daysAgo,
        mealKey: tpl.mealKey,
        cookedTime: tpl.cookedTime,
        tag: tpl.tag,
        tagTone: tpl.tagTone,
        totalKcal: tpl.fallbackKcal,
        dishes,
      })
    })

    return records.sort((a, b) => a.daysAgo - b.daysAgo)
  }, [catalogDishes, history, now])

  // Danh sách các tháng có trong dữ liệu lịch sử để hiển thị trong bộ lọc
  const monthOptions = useMemo(() => {
    const keys = []
    const seen = new Set()
    mealRecords.forEach(item => {
      if (!seen.has(item.monthKey)) {
        seen.add(item.monthKey)
        keys.push(item.monthKey)
      }
    })
    return [
      { value: 'all', label: `Tháng này & gần đây (${currentMonthKey})` },
      ...keys.map(k => ({
        value: k,
        label: k === currentMonthKey ? `Tháng này (${k})` : `Tháng ${k}`,
      })),
    ]
  }, [mealRecords, currentMonthKey])

  // Áp dụng đồng thời 3 bộ lọc: Tháng + Loại bữa ăn + Từ khóa tên món
  const filteredRecords = useMemo(() => {
    const q = normalizeText(searchQuery)
    return mealRecords.filter(rec => {
      if (selectedMonth !== 'all' && rec.monthKey !== selectedMonth) return false
      if (selectedMeal !== 'all' && rec.mealKey !== selectedMeal) return false
      if (q) {
        const hitDish = rec.dishes.some(d => normalizeText(d.name).includes(q))
        const hitDate = normalizeText(rec.dateLabel).includes(q)
        if (!hitDish && !hitDate) return false
      }
      return true
    })
  }, [mealRecords, selectedMonth, selectedMeal, searchQuery])

  // Tính 2 chỉ số KPI (KHÔNG có thẻ Đánh giá trung bình)
  const kpiStats = useMemo(() => {
    const source = filteredRecords.length > 0 ? filteredRecords : mealRecords
    const counts = new Map()
    source.forEach(rec => {
      rec.dishes.forEach(d => {
        counts.set(d.name, (counts.get(d.name) || 0) + 1)
      })
    })
    const topDishes = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name]) => name)

    const last30Count = filteredRecords.filter(rec => rec.daysAgo <= 30).length
    return {
      totalMeals: filteredRecords.length,
      periodNote:
        selectedMonth === 'all' && selectedMeal === 'all' && !searchQuery.trim()
          ? `Trong đó ${last30Count} mâm trong 30 ngày qua`
          : 'Theo bộ lọc đang chọn',
      favoriteDishes: topDishes.length > 0 ? topDishes.join(', ') : 'Chưa có dữ liệu',
    }
  }, [filteredRecords, mealRecords, selectedMonth, selectedMeal, searchQuery])

  // Phân trang
  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredRecords.slice(start, start + PAGE_SIZE)
  }, [filteredRecords, safePage])

  /** Đưa món chính của mâm cơm vào thực đơn hôm nay và thông báo cho người dùng. */
  function handleRecookMeal(record) {
    const primaryDish = record.dishes.find(d => d.id) || null
    const todayIdx = (now.getDay() + 6) % 7 // 0 = Thứ Hai .. 6 = Chủ Nhật
    if (primaryDish?.id && setWeekMeal) {
      setWeekMeal(todayIdx, record.mealKey, primaryDish.id)
      toast(`Đã đưa "${primaryDish.name}" vào ${MEAL_LABELS[record.mealKey].toLowerCase()} hôm nay!`)
    } else {
      toast(`Đã chọn nấu lại mâm cơm ngày ${record.dateLabel.split(', ')[1] || ''}`)
    }
    if (onNavigate) onNavigate('plan')
  }

  /** Mở công thức chi tiết của món ăn được chọn trong trang Vào bếp. */
  function handleViewRecipe(dish) {
    if (dish?.id && onShowRecipe) {
      onShowRecipe(dish.id)
      return
    }
    const fallbackId = catalogDishes[0]?.id
    if (fallbackId && onShowRecipe) {
      onShowRecipe(fallbackId)
    } else if (onNavigate) {
      onNavigate('recipes')
    }
  }

  return (
    <section id="page-meal-history" className="mh-page">
      {/* Tiêu đề trang (không nhắc tới đánh giá) */}
      <header className="mh-head">
        <h1 className="mh-title">Lịch sử mâm cơm đã nấu</h1>
        <p className="mh-subtitle">
          Xem lại danh sách các mâm cơm gia đình đã thực hiện và nấu lại nhanh
        </p>
      </header>

      {/* Thanh bộ lọc: Chọn tháng · Loại bữa ăn · Tìm kiếm món (đã bỏ lọc Đánh giá) */}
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
            <ChevronDown size={14} strokeWidth={2} className="mh-select-chev" aria-hidden="true" />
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
            <ChevronDown size={14} strokeWidth={2} className="mh-select-chev" aria-hidden="true" />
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

      {/* 2 thẻ KPI tổng quan (đã bỏ thẻ Đánh giá trung bình) */}
      <div className="mh-kpi-grid">
        <article className="mh-kpi-card">
          <div className="mh-kpi-label">
            <CalendarCheck2 size={15} strokeWidth={2} aria-hidden="true" />
            <span>Mâm cơm đã chốt</span>
          </div>
          <strong className="mh-kpi-value">
            {nutritionReport?.total_meals > 0 ? nutritionReport.total_meals : kpiStats.totalMeals} mâm cơm
          </strong>
          <span className="mh-kpi-sub">
            {nutritionReport?.total_meals > 0
              ? `Ghi nhận thực tế trong ${reportDays} ngày qua (${nutritionReport.total_recipes} lượt món)`
              : kpiStats.periodNote}
          </span>
        </article>

        <article className="mh-kpi-card">
          <div className="mh-kpi-label">
            <Heart size={15} strokeWidth={2} aria-hidden="true" />
            <span>Món ăn yêu thích nhất</span>
          </div>
          <strong className="mh-kpi-value mh-kpi-value--dishes">{kpiStats.favoriteDishes}</strong>
          <span className="mh-kpi-sub">Được cả nhà lặp lại nhiều nhất</span>
        </article>
      </div>

      {/* Khối báo cáo dinh dưỡng & chi phí thực tế từ Backend (`GET /api/v1/reports/nutrition`) */}
      {isAuthenticated && (nutritionReport || reportLoading) && (
        <section className="mh-report-card" aria-label="Thống kê dinh dưỡng và chi phí từ lịch sử">
          <div className="mh-report-head">
            <div className="mh-report-title-wrap">
              <BarChart3 size={17} strokeWidth={2} aria-hidden="true" />
              <div>
                <h2>Thống kê dinh dưỡng &amp; chi phí thực tế</h2>
                <p>
                  Tổng hợp từ lịch sử bữa ăn trên hệ thống cho {personCount} khẩu phần
                </p>
              </div>
            </div>
            <div className="mh-report-range" role="group" aria-label="Khoảng thời gian thống kê">
              {[7, 30, 90].map(d => (
                <button
                  key={d}
                  type="button"
                  className={`mh-range-pill${reportDays === d ? ' is-active' : ''}`}
                  onClick={() => setReportDays(d)}
                >
                  {d} ngày
                </button>
              ))}
            </div>
          </div>

          {reportLoading ? (
            <p className="mh-report-empty">Đang tổng hợp báo cáo dinh dưỡng từ máy chủ…</p>
          ) : nutritionReport && nutritionReport.total_meals > 0 ? (
            <div className="mh-report-body">
              <div className="mh-report-metrics">
                <div className="mh-metric-item">
                  <span>
                    <Wallet size={13} strokeWidth={2} aria-hidden="true" /> Chi phí TB / ngày
                  </span>
                  <strong>
                    {Math.round(nutritionReport.average_daily_cost || 0).toLocaleString('vi-VN')}đ
                  </strong>
                  <small>
                    Tổng {Math.round(nutritionReport.total_estimated_cost || 0).toLocaleString('vi-VN')}đ
                  </small>
                </div>
                <div className="mh-metric-item">
                  <span>
                    <Flame size={13} strokeWidth={2} aria-hidden="true" /> Năng lượng TB / ngày
                  </span>
                  {/* Đọc đúng cặp key `kcal` và `carb` từ Backend `report_service.py` */}
                  <strong>
                    {Math.round(
                      nutritionReport.average_daily_nutrition?.kcal ??
                        nutritionReport.average_daily_nutrition?.calories ??
                        0
                    ).toLocaleString('vi-VN')}{' '}
                    kcal
                  </strong>
                  <small>
                    Đạm {Math.round(nutritionReport.average_daily_nutrition?.protein || 0)}g · Carb{' '}
                    {Math.round(
                      nutritionReport.average_daily_nutrition?.carb ??
                        nutritionReport.average_daily_nutrition?.carbs ??
                        0
                    )}
                    g · Béo {Math.round(nutritionReport.average_daily_nutrition?.fat || 0)}g
                  </small>
                </div>
              </div>

              {Array.isArray(nutritionReport.protein_distribution) &&
                nutritionReport.protein_distribution.length > 0 && (
                  <div className="mh-protein-dist">
                    <span className="mh-protein-heading">Phân bổ nhóm đạm chính</span>
                    <div className="mh-protein-bars">
                      {nutritionReport.protein_distribution.slice(0, 5).map(item => (
                        <div key={item.protein_group} className="mh-protein-row">
                          <span className="mh-protein-name">{item.protein_group}</span>
                          <div className="mh-protein-track">
                            <div
                              className="mh-protein-fill"
                              style={{ width: `${Math.min(100, Math.round(item.percentage || 0))}%` }}
                            />
                          </div>
                          <span className="mh-protein-pct">
                            {Math.round(item.percentage || 0)}% ({item.dish_count})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          ) : (
            <p className="mh-report-empty">
              Chưa có bữa ăn nào được chốt trên hệ thống trong {reportDays} ngày gần đây. Hãy bấm{' '}
              <strong>Chốt mâm cơm</strong> ở trang Lên thực đơn để bắt đầu ghi nhận dinh dưỡng thực tế.
            </p>
          )}
        </section>
      )}

      {/* Danh sách các mâm cơm đã nấu (không có đánh giá sao) */}
      {pageItems.length === 0 ? (
        <div className="mh-empty">
          <UtensilsCrossed size={28} strokeWidth={1.7} aria-hidden="true" />
          <strong>Không tìm thấy mâm cơm phù hợp</strong>
          <p>Hãy thử đổi bộ lọc tháng, loại bữa ăn hoặc xóa từ khóa tìm kiếm.</p>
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
        </div>
      ) : (
        <div className="mh-list">
          {pageItems.map(record => (
            <article key={record.id} className="mh-card">
              <div className="mh-card-top">
                <div className="mh-card-meta">
                  <strong>{record.dateLabel}</strong>
                  <span className="mh-dot" aria-hidden="true">·</span>
                  <span>{MEAL_LABELS[record.mealKey]}</span>
                  <span className="mh-dot" aria-hidden="true">·</span>
                  <span>Đã nấu lúc {record.cookedTime}</span>
                </div>

                <span className={`mh-badge mh-badge--${record.tagTone}`}>
                  {record.tag} · {record.totalKcal.toLocaleString('vi-VN')} kcal
                </span>
              </div>

              <div className="mh-card-bottom">
                <div className="mh-dish-chips" aria-label="Các món trong mâm cơm">
                  {record.dishes.map((dish, idx) => (
                    <button
                      key={`${record.id}-dish-${idx}`}
                      type="button"
                      className="mh-dish-chip"
                      onClick={() => handleViewRecipe(dish)}
                      title={`Xem công thức ${dish.name}`}
                    >
                      {dish.name}
                    </button>
                  ))}
                </div>

                <div className="mh-card-actions">
                  <button
                    type="button"
                    className="mh-btn-outline"
                    onClick={() => handleRecookMeal(record)}
                  >
                    <RefreshCw size={14} strokeWidth={2.1} aria-hidden="true" />
                    <span>Nấu lại mâm này</span>
                  </button>
                  <button
                    type="button"
                    className="mh-btn-outline"
                    onClick={() => handleViewRecipe(record.dishes[0])}
                  >
                    <Eye size={14} strokeWidth={2.1} aria-hidden="true" />
                    <span>Xem công thức chi tiết</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Thanh phân trang gọn gàng cuối trang */}
      {totalPages > 1 && (
        <nav className="mh-pagination" aria-label="Phân trang lịch sử mâm cơm">
          <button
            type="button"
            className="mh-page-nav"
            disabled={safePage <= 1}
            onClick={() => setPage(p => Math.max(1, p - 1))}
          >
            Trước
          </button>

          {Array.from({ length: totalPages }, (_, i) => i + 1).map(num => (
            <button
              key={num}
              type="button"
              className={`mh-page-num${num === safePage ? ' is-active' : ''}`}
              aria-current={num === safePage ? 'page' : undefined}
              onClick={() => setPage(num)}
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            className="mh-page-nav"
            disabled={safePage >= totalPages}
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
          >
            Sau
          </button>
        </nav>
      )}
    </section>
  )
}
