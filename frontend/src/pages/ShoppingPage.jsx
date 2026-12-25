/**
 * @file pages/ShoppingPage.jsx
 * @description Trang Đi chợ ("The Smart Grocery Journal – Cuốn sổ đi chợ thông minh"):
 * Bố cục tạp chí mở toàn chiều rộng trên nền kem (#f2f4ec), ảnh header toàn khung,
 * lưới 2 cột 68%/32% (Danh sách theo nhóm bên trái + Sidebar ngữ cảnh Món ăn / Nhóm / Tủ lạnh bên phải).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
  Refrigerator,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import marketFreshPhoto from '@/assets/shopping-market-hero.jpg'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { GROCERY_GROUPS, classifyIngredient, groupByStall } from '@/utils/groceryStalls'
import { useHeroParallax } from '@/utils/useHeroMotion'
import { ingredientsApi } from '@/services'
import { stripDishEmoji } from '@/services/recipesApi'

const UNIT_OPTIONS = ['g', 'kg', 'quả', 'bó', 'củ', 'ml', 'lít', 'gói', 'hộp', 'phần', 'muỗng']

function normalizeIngText(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/^[\d.,/]+\s*\S*\s+/, '')
    .trim()
}

function parseQtyUnit(qtyRaw) {
  const str = String(qtyRaw || '').trim()
  const match = str.match(/^(\d+(?:[.,]\d+)?)(\s*)(.*)$/)
  if (!match) return null
  const num = Number(match[1].replace(',', '.'))
  if (!Number.isFinite(num) || num <= 0) return null
  const unit = match[3].trim()
  return { num, space: match[2], unit, unitKey: unit.toLowerCase() }
}

function formatQtyNum(val) {
  const rounded = Math.round(val * 100) / 100
  return Number.isInteger(rounded) ? String(rounded) : String(rounded)
}

function mergeGroupItems(items) {
  const merged = []
  const byKey = new Map()
  items.forEach(item => {
    const parsed = parseQtyUnit(item.qty)
    const normName = String(item.name || '').trim().toLowerCase()
    if (parsed && parsed.unitKey && normName) {
      const mergeKey = `${normName}__${parsed.unitKey}`
      const existing = byKey.get(mergeKey)
      if (existing) {
        existing._sum += parsed.num
        existing.qty = `${formatQtyNum(existing._sum)}${existing._space}${existing._unit}`
        existing.indices.push(item.idx)
        return
      }
      const entry = {
        ...item,
        qty: `${formatQtyNum(parsed.num)}${parsed.space}${parsed.unit}`,
        indices: [item.idx],
        _sum: parsed.num,
        _space: parsed.space,
        _unit: parsed.unit,
      }
      byKey.set(mergeKey, entry)
      merged.push(entry)
      return
    }
    merged.push({ ...item, indices: [item.idx] })
  })
  return merged
}

function buildMealContextLookup(weekPlan, catalogDishes, dishCache) {
  const dishById = { ...dishCache }
  if (Array.isArray(catalogDishes)) {
    catalogDishes.forEach(d => {
      if (d?.id && !dishById[d.id]) dishById[d.id] = d
    })
  }

  const plannedDishes = []
  const seenDishIds = new Set()
  if (Array.isArray(weekPlan)) {
    weekPlan.forEach(day => {
      if (!day) return
      ;['breakfast', 'lunch', 'dinner'].forEach(slot => {
        const id = day[slot]
        const dish = id ? dishById[id] : null
        if (dish && !seenDishIds.has(dish.id)) {
          seenDishIds.add(dish.id)
          plannedDishes.push(dish)
        }
      })
    })
  }

  const findMealsForIngredient = ingName => {
    const target = String(ingName || '').toLowerCase().trim()
    if (target.length < 2) return []
    const matched = []
    plannedDishes.forEach(dish => {
      if (!Array.isArray(dish.ingredients)) return
      const hit = dish.ingredients.some(rawIng => {
        const rawText =
          typeof rawIng === 'string'
            ? rawIng
            : rawIng?.ingredient_name || rawIng?.name || ''
        const lowerRaw = rawText.toLowerCase()
        const normRaw = normalizeIngText(rawText)
        return lowerRaw.includes(target) || (normRaw.length >= 2 && target.includes(normRaw))
      })
      if (hit) {
        matched.push({ id: dish.id, name: stripDishEmoji(dish.name) })
      }
    })
    return matched
  }

  return { plannedDishes, findMealsForIngredient }
}

export default function ShoppingPage({ onShowRecipe, onNavigate }) {
  const toast = useToast()
  const { isAuthenticated } = useAuth()
  const { parallaxStyle, handleMouseMove, handleMouseLeave } = useHeroParallax()
  const {
    ingredients,
    checked,
    checkIngredient,
    addIngredient,
    updateIngredient,
    removeIngredient,
    clearChecked,
    shoppingLists,
    activeShoppingListId,
    shoppingSyncStatus,
    autoAddPurchasedToFridge,
    setAutoAddPurchasedToFridge,
    selectShoppingList,
    createShoppingList,
    renameShoppingList,
    deleteShoppingList,
    fridgeItems,
    fridgeRecords,
    addFridgeItem,
    removeFridgeItem,
    weekPlan,
    catalogDishes,
    catalogLoading,
    dishCache,
  } = useApp()

  const [addOpen, setAddOpen] = useState(false)
  const [fridgeOpen, setFridgeOpen] = useState(false)
  const [completedOpen, setCompletedOpen] = useState(false)
  const [activeGroupTab, setActiveGroupTab] = useState('all')
  const [selectedDishId, setSelectedDishId] = useState(null)
  const [collapsedGroups, setCollapsedGroups] = useState(() => new Set())

  // Quản lý nhiều sổ đi chợ
  const [newListOpen, setNewListOpen] = useState(false)
  const [newListName, setNewListName] = useState('')
  const [renamingList, setRenamingList] = useState(false)
  const [renameListName, setRenameListName] = useState('')
  const [confirmDeleteList, setConfirmDeleteList] = useState(false)
  const [listBusy, setListBusy] = useState(false)

  // Form thêm nguyên liệu nhanh
  const [itemName, setItemName] = useState('')
  const [itemQty, setItemQty] = useState('1')
  const [itemUnit, setItemUnit] = useState('phần')
  const [itemGroup, setItemGroup] = useState('veggie')
  const [manualGroupPicked, setManualGroupPicked] = useState(false)

  // Autocomplete API
  const [suggestions, setSuggestions] = useState([])
  const [suggestLoading, setSuggestLoading] = useState(false)
  const [suggestError, setSuggestError] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)

  // Sửa nhanh số lượng / nhóm & xác nhận xóa an toàn
  const [editingIdx, setEditingIdx] = useState(null)
  const [editingQty, setEditingQty] = useState('')
  const [editingGroup, setEditingGroup] = useState('other')
  const [confirmDeleteIdx, setConfirmDeleteIdx] = useState(null)
  const [confirmClearDone, setConfirmClearDone] = useState(false)

  // Tủ lạnh kèm số lượng, đơn vị & hạn sử dụng
  const [fridgeInput, setFridgeInput] = useState('')
  const [fridgeQty, setFridgeQty] = useState('1')
  const [fridgeUnit, setFridgeUnit] = useState('phần')
  const [fridgeExpiry, setFridgeExpiry] = useState('')

  const nameInputRef = useRef(null)
  const suggestWrapRef = useRef(null)
  const fridgeDrawerRef = useRef(null)

  const { plannedDishes, findMealsForIngredient } = useMemo(
    () => buildMealContextLookup(weekPlan, catalogDishes, dishCache),
    [weekPlan, catalogDishes, dishCache]
  )

  const nonEmptyGroups = useMemo(() => {
    const grouped = groupByStall(ingredients)
    return grouped
      .map(g => ({
        ...g,
        items: mergeGroupItems(g.items.filter(item => !checked.has(item.idx))),
      }))
      .filter(g => g.items.length > 0)
  }, [ingredients, checked])

  const completedItems = useMemo(() => {
    const list = []
    ingredients.forEach((item, idx) => {
      if (checked.has(idx)) {
        const groupKey = classifyIngredient(item[0], item[2])
        const groupLabel = GROCERY_GROUPS.find(g => g.key === groupKey)?.label || 'Khác'
        list.push({ name: item[0], qty: item[1], groupLabel, idx })
      }
    })
    return mergeGroupItems(list)
  }, [ingredients, checked])

  const remaining = useMemo(
    () => nonEmptyGroups.reduce((sum, g) => sum + g.items.length, 0),
    [nonEmptyGroups]
  )
  const bought = completedItems.length
  const total = remaining + bought
  const pct = total > 0 ? Math.round((bought / total) * 100) : 0

  // Thống kê các món ăn trong thực đơn gắn với nguyên liệu đang đi chợ
  const menuDishesSummary = useMemo(() => {
    const counts = new Map()
    nonEmptyGroups.forEach(g => {
      g.items.forEach(item => {
        const refs = findMealsForIngredient(item.name)
        refs.forEach(dish => {
          const cur = counts.get(dish.id) || { id: dish.id, name: dish.name, needCount: 0 }
          cur.needCount += 1
          counts.set(dish.id, cur)
        })
      })
    })
    if (counts.size > 0) {
      return Array.from(counts.values()).sort((a, b) => b.needCount - a.needCount)
    }
    return plannedDishes.slice(0, 5).map(d => ({
      id: d.id,
      name: stripDishEmoji(d.name),
      needCount: 0,
    }))
  }, [nonEmptyGroups, findMealsForIngredient, plannedDishes])

  const activeDishFilter = useMemo(
    () => (selectedDishId ? menuDishesSummary.find(d => d.id === selectedDishId) || null : null),
    [selectedDishId, menuDishesSummary]
  )

  const effectiveGroupTab =
    activeGroupTab === 'all' || nonEmptyGroups.some(g => g.key === activeGroupTab)
      ? activeGroupTab
      : 'all'

  const visibleGroups = useMemo(() => {
    const base =
      effectiveGroupTab === 'all'
        ? nonEmptyGroups
        : nonEmptyGroups.filter(g => g.key === effectiveGroupTab)
    if (!activeDishFilter) return base
    return base
      .map(g => ({
        ...g,
        items: g.items.filter(item =>
          findMealsForIngredient(item.name).some(ref => ref.id === activeDishFilter.id)
        ),
      }))
      .filter(g => g.items.length > 0)
  }, [nonEmptyGroups, effectiveGroupTab, activeDishFilter, findMealsForIngredient])

  // Đối chiếu nhanh tủ lạnh với danh sách cần mua
  const fridgeMatches = useMemo(() => {
    if (!fridgeItems.length) return []
    const lowerFridge = fridgeItems.map(f => ({ raw: f, norm: f.toLowerCase().trim() }))
    const matched = []
    ingredients.forEach(it => {
      const ingName = String(it[0] || '').trim()
      const lowerIng = ingName.toLowerCase()
      if (lowerFridge.some(f => f.norm && (lowerIng.includes(f.norm) || f.norm.includes(lowerIng)))) {
        if (!matched.includes(ingName)) matched.push(ingName)
      }
    })
    return matched
  }, [fridgeItems, ingredients])

  // Gắn metadata số lượng & hạn sử dụng từ fridgeRecords cho từng item trong Tủ lạnh
  const fridgeDisplayList = useMemo(() => {
    const byName = new Map()
    ;(fridgeRecords || []).forEach(rec => {
      if (rec?.ingredient_name) {
        byName.set(rec.ingredient_name.trim().toLowerCase(), rec)
      }
    })
    return fridgeItems.map(name => {
      const rec = byName.get(String(name || '').trim().toLowerCase()) || null
      const days = rec?.days_until_expiry
      const isExpired = Boolean(rec?.is_expired || (days !== null && days !== undefined && days < 0))
      const isSoon = !isExpired && days !== null && days !== undefined && days <= 3
      let expiryText = ''
      if (rec) {
        if (isExpired) {
          expiryText = 'Hết hạn'
        } else if (days === 0) {
          expiryText = 'Hết hạn hôm nay'
        } else if (days !== null && days !== undefined && days <= 7) {
          expiryText = `Còn ${days} ngày`
        } else if (rec.expiry_date) {
          expiryText = String(rec.expiry_date).slice(0, 10)
        }
      }
      return {
        name,
        rec,
        isExpired,
        isSoon,
        expiryText,
      }
    })
  }, [fridgeItems, fridgeRecords])

  const expiringCount = useMemo(
    () => fridgeDisplayList.filter(item => item.isExpired || item.isSoon).length,
    [fridgeDisplayList]
  )

  const activeListObj = useMemo(
    () => (shoppingLists || []).find(l => l.shopping_list_id === activeShoppingListId) || null,
    [shoppingLists, activeShoppingListId]
  )

  // Gợi ý Autocomplete từ API `/api/v1/ingredients`
  useEffect(() => {
    const keyword = itemName.trim()
    if (!addOpen || !keyword) return
    let active = true
    const timer = setTimeout(() => {
      setSuggestLoading(true)
      setSuggestError('')
      ingredientsApi
        .list({ q: keyword, limit: 6 })
        .then(({ items }) => {
          if (!active) return
          setSuggestions(items || [])
          setSuggestLoading(false)
        })
        .catch(() => {
          if (!active) return
          setSuggestions([])
          setSuggestError('Không tải được gợi ý từ máy chủ, bạn vẫn có thể nhập tay.')
          setSuggestLoading(false)
        })
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [addOpen, itemName])

  // Focus & phím tắt Escape
  useEffect(() => {
    if (!addOpen) return undefined
    const focusTimer = setTimeout(() => nameInputRef.current?.focus(), 40)
    function onDocClick(e) {
      if (suggestWrapRef.current && !suggestWrapRef.current.contains(e.target)) {
        setShowSuggestions(false)
      }
    }
    function onKeyEsc(e) {
      if (e.key === 'Escape') {
        if (showSuggestions) setShowSuggestions(false)
        else setAddOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKeyEsc)
    return () => {
      clearTimeout(focusTimer)
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKeyEsc)
    }
  }, [addOpen, showSuggestions])

  function toggleGroupCollapse(groupKey) {
    setCollapsedGroups(prev => {
      const next = new Set(prev)
      if (next.has(groupKey)) next.delete(groupKey)
      else next.add(groupKey)
      return next
    })
  }

  function handleNameChange(val) {
    setItemName(val)
    if (!val.trim()) {
      setSuggestions([])
      setSuggestLoading(false)
      setSuggestError('')
    } else {
      setShowSuggestions(true)
    }
    if (!manualGroupPicked && val.trim()) {
      setItemGroup(classifyIngredient(val))
    }
  }

  function handlePickSuggestion(item) {
    setItemName(item.ingredient_name)
    const detected = classifyIngredient(item.ingredient_name, item.market_stall)
    setItemGroup(detected)
    setManualGroupPicked(false)
    setShowSuggestions(false)
    setSuggestions([])
  }

  function handleAddSubmit(e) {
    e.preventDefault()
    const cleanName = itemName.trim()
    if (!cleanName) {
      toast('Nhập tên nguyên liệu trước nhé')
      nameInputRef.current?.focus()
      return
    }
    const cleanQty = itemQty.trim() || '1'
    const fullQty = itemUnit ? `${cleanQty} ${itemUnit}` : cleanQty
    addIngredient(cleanName, fullQty, itemGroup)
    toast(`Đã thêm "${cleanName}" (${fullQty}) vào sổ đi chợ`)
    setItemName('')
    setItemQty('1')
    setManualGroupPicked(false)
    setSuggestions([])
    setShowSuggestions(false)
    nameInputRef.current?.focus()
  }

  function startEditQty(item) {
    setEditingIdx(item.idx)
    setEditingQty(item.qty || '')
    setEditingGroup(item.groupKey || 'other')
    setConfirmDeleteIdx(null)
  }

  function saveEditQty(item) {
    const clean = editingQty.trim() || '1 phần'
    updateIngredient(item.idx, { qty: clean, marketStall: editingGroup })
    const extras = (item.indices || []).slice(1).sort((a, b) => b - a)
    extras.forEach(extraIdx => removeIngredient(extraIdx))
    setEditingIdx(null)
    toast(`Đã cập nhật "${item.name}" (${clean})`)
  }

  function handleConfirmDelete(item) {
    const toDelete = [...(item.indices || [item.idx])].sort((a, b) => b - a)
    toDelete.forEach(targetIdx => removeIngredient(targetIdx))
    setConfirmDeleteIdx(null)
    toast(`Đã xóa "${item.name}" khỏi sổ đi chợ`)
  }

  function handleToggleCheckGroupItem(item, checkedVal) {
    const targets = item.indices && item.indices.length > 0 ? item.indices : [item.idx]
    targets.forEach(targetIdx => checkIngredient(targetIdx, checkedVal))
  }

  function jumpToGroup(groupKey) {
    setSelectedDishId(null)
    setActiveGroupTab('all')
    setCollapsedGroups(prev => {
      if (!prev.has(groupKey)) return prev
      const next = new Set(prev)
      next.delete(groupKey)
      return next
    })
    requestAnimationFrame(() => {
      document.getElementById(`sj-group-${groupKey}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }

  function openFridgeQuick() {
    setFridgeOpen(true)
    requestAnimationFrame(() => {
      fridgeDrawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  function handleClearDone() {
    clearChecked()
    setConfirmClearDone(false)
    toast('Đã dọn sạch nguyên liệu đã mua')
  }

  function handleFridgeSubmit(e) {
    e.preventDefault()
    const raw = fridgeInput.trim()
    const val = raw.toLowerCase()
    if (!val) {
      toast('Nhập tên nguyên liệu nhà bạn đang có sẵn nhé')
      return
    }
    const parsedQty = Number(fridgeQty)
    addFridgeItem(raw, {
      quantity: Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 1,
      unit: fridgeUnit || 'phần',
      expiry_date: fridgeExpiry || null,
    })
    const foundIdx = ingredients.findIndex(item => item[0].toLowerCase().includes(val))
    if (foundIdx !== -1) {
      checkIngredient(foundIdx, true)
      toast(`Đã gạch "${ingredients[foundIdx][0]}" và lưu vào tủ lạnh`)
    } else {
      toast(`Đã ghi nhận "${raw}" có sẵn trong tủ lạnh`)
    }
    setFridgeInput('')
    setFridgeQty('1')
    setFridgeUnit('phần')
    setFridgeExpiry('')
  }

  async function handleCreateList(e) {
    e.preventDefault()
    const title = newListName.trim()
    if (!title) {
      toast('Nhập tên sổ đi chợ mới')
      return
    }
    setListBusy(true)
    try {
      await createShoppingList(title)
      setNewListName('')
      setNewListOpen(false)
      toast(`Đã tạo sổ "${title}"`)
    } catch (err) {
      toast(err?.message || 'Không thể tạo sổ đi chợ lúc này')
    } finally {
      setListBusy(false)
    }
  }

  async function handleRenameList(e) {
    e.preventDefault()
    const title = renameListName.trim()
    if (!title || !activeShoppingListId) return
    setListBusy(true)
    try {
      await renameShoppingList(activeShoppingListId, title)
      setRenamingList(false)
      toast(`Đã đổi tên thành "${title}"`)
    } catch (err) {
      toast(err?.message || 'Không thể đổi tên sổ')
    } finally {
      setListBusy(false)
    }
  }

  async function handleDeleteList() {
    if (!activeShoppingListId) return
    setListBusy(true)
    try {
      await deleteShoppingList(activeShoppingListId)
      setConfirmDeleteList(false)
      toast('Đã xóa sổ đi chợ')
    } catch (err) {
      toast(err?.message || 'Không thể xóa sổ đi chợ')
    } finally {
      setListBusy(false)
    }
  }

  return (
    <section id="page-shopping" className="sj-page">
      {/* A. ĐẦU TRANG EDITORIAL TOÀN KHUNG + TIẾN ĐỘ MUA SẮM + MOTION */}
      <header
        className="sj-intro"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
      >
        <div className="dm-hero-parallax" style={parallaxStyle} aria-hidden="true">
          <img
            src={marketFreshPhoto}
            alt="Sạp rau củ tươi sống tại chợ Việt Nam"
            className="sj-intro-bg dm-hero-kenburns"
            loading="eager"
          />
        </div>
        <div className="sj-intro-scrim" aria-hidden="true" />

        <div className="sj-intro-copy">
          <span className="sj-eyebrow dm-stagger-1">SỔ TAY ĐI CHỢ • MÂM CƠM GIA ĐÌNH</span>
          <h1 className="sj-title dm-stagger-2">Đi chợ thôi!</h1>
          <p className="sj-lead dm-stagger-3">
            Mọi nguyên liệu cho những bữa cơm ngon đều bắt đầu từ đây.
          </p>

          <div className="sj-progress-wrap dm-stagger-4">
            <div className="sj-progress-text">
              {total === 0 ? (
                <span>Sổ đi chợ hiện đang trống</span>
              ) : remaining === 0 ? (
                <strong>Đã chọn mua đủ {total}/{total} nguyên liệu</strong>
              ) : (
                <span>
                  Đã chọn mua <strong>{bought}/{total}</strong> nguyên liệu
                </span>
              )}
              {catalogLoading && (
                <em className="sj-sync-note">Đang đồng bộ thực đơn…</em>
              )}
            </div>
            <div className="sj-progress-bar" aria-hidden="true">
              <div className="sj-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </header>

      {/* B. KHU VỰC ĐI CHỢ MỞ TOÀN CHIỀU RỘNG */}
      <div className="sj-journal">
        {/* Thanh điều khiển gắn liền mép trên Tờ Sổ (Sticky trên Mobile) */}
        <div className="sj-toolbar">
          <div className="sj-mobile-progress" aria-hidden="true">
            <span>
              {total === 0 ? 'Sổ trống' : `Đã chọn mua ${bought}/${total} nguyên liệu`}
            </span>
            <div className="sj-progress-bar">
              <div className="sj-progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

          <div className="sj-toolbar-row">
            <nav className="sj-filter-tabs" aria-label="Lọc theo nhóm nguyên liệu">
              <button
                type="button"
                className={effectiveGroupTab === 'all' ? 'is-active' : ''}
                onClick={() => setActiveGroupTab('all')}
              >
                Tất cả
              </button>
              {nonEmptyGroups.map(g => (
                <button
                  key={g.key}
                  type="button"
                  className={effectiveGroupTab === g.key ? 'is-active' : ''}
                  onClick={() => setActiveGroupTab(g.key)}
                >
                  {g.label}
                </button>
              ))}
            </nav>

            <div className="sj-toolbar-actions">
              <button
                type="button"
                className={`sj-btn-ghost${fridgeOpen ? ' is-open' : ''}`}
                onClick={() => setFridgeOpen(o => !o)}
                aria-expanded={fridgeOpen}
              >
                <Refrigerator size={15} strokeWidth={2} />
                <span>Tủ lạnh ({fridgeItems.length})</span>
              </button>

              <button
                type="button"
                className="sj-btn-accent"
                onClick={() => setAddOpen(o => !o)}
                aria-expanded={addOpen}
              >
                <Plus size={15} strokeWidth={2.2} />
                <span>Thêm nguyên liệu</span>
              </button>
            </div>
          </div>

          {/* Thanh quản lý nhiều sổ đi chợ & đồng bộ Tủ lạnh */}
          <div className="sj-sync-bar">
            <div className="sj-list-switcher">
              {isAuthenticated && shoppingLists && shoppingLists.length > 0 ? (
                <>
                  <span className="sj-sync-label">Sổ đang mở:</span>
                  <select
                    className="sj-list-select"
                    value={activeShoppingListId || ''}
                    onChange={e => {
                      setConfirmDeleteList(false)
                      setRenamingList(false)
                      selectShoppingList(Number(e.target.value))
                    }}
                    aria-label="Chọn sổ đi chợ"
                    disabled={listBusy}
                  >
                    {shoppingLists.map(list => (
                      <option key={list.shopping_list_id} value={list.shopping_list_id}>
                        {list.list_name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="sj-sync-mini-btn"
                    onClick={() => {
                      setNewListOpen(v => !v)
                      setRenamingList(false)
                      setConfirmDeleteList(false)
                    }}
                    disabled={listBusy}
                  >
                    <Plus size={13} strokeWidth={2.2} />
                    <span>Sổ mới</span>
                  </button>
                  {activeListObj && (
                    <button
                      type="button"
                      className="sj-sync-mini-btn"
                      onClick={() => {
                        setRenameListName(activeListObj.list_name || '')
                        setRenamingList(v => !v)
                        setNewListOpen(false)
                        setConfirmDeleteList(false)
                      }}
                      title="Đổi tên sổ"
                      disabled={listBusy}
                    >
                      <Pencil size={12} strokeWidth={2} />
                      <span>Đổi tên</span>
                    </button>
                  )}
                  {shoppingLists.length > 1 && activeListObj && !confirmDeleteList && (
                    <button
                      type="button"
                      className="sj-sync-mini-btn is-danger"
                      onClick={() => setConfirmDeleteList(true)}
                      title="Xóa sổ này"
                      disabled={listBusy}
                    >
                      <Trash2 size={12} strokeWidth={2} />
                    </button>
                  )}
                  {confirmDeleteList && (
                    <>
                      <button
                        type="button"
                        className="sj-sync-mini-btn is-danger"
                        onClick={handleDeleteList}
                        disabled={listBusy}
                      >
                        Xóa sổ
                      </button>
                      <button
                        type="button"
                        className="sj-sync-mini-btn"
                        onClick={() => setConfirmDeleteList(false)}
                      >
                        Hủy
                      </button>
                    </>
                  )}
                </>
              ) : (
                <span className="sj-sync-label">Sổ đi chợ gia đình</span>
              )}
            </div>

            <div className="sj-sync-right">
              <label className="sj-auto-fridge-toggle">
                <input
                  type="checkbox"
                  checked={autoAddPurchasedToFridge}
                  onChange={e => setAutoAddPurchasedToFridge(e.target.checked)}
                />
                <span>Tự lưu đồ đã mua vào tủ lạnh</span>
              </label>

              <span
                className={`sj-sync-pill is-${shoppingSyncStatus || 'local'}`}
                title={
                  shoppingSyncStatus === 'synced'
                    ? 'Danh sách đi chợ đã đồng bộ với tài khoản'
                    : shoppingSyncStatus === 'syncing'
                      ? 'Đang lưu thay đổi lên máy chủ'
                      : 'Đang lưu trên thiết bị'
                }
              >
                {shoppingSyncStatus === 'synced'
                  ? 'Đã đồng bộ'
                  : shoppingSyncStatus === 'syncing'
                    ? 'Đang lưu…'
                    : 'Lưu cục bộ'}
              </span>
            </div>
          </div>

          {newListOpen && (
            <form className="sj-newlist-form" onSubmit={handleCreateList}>
              <input
                type="text"
                value={newListName}
                onChange={e => setNewListName(e.target.value)}
                placeholder="Tên sổ đi chợ mới (VD: Tiệc cuối tuần, Chợ sáng Thứ 7)..."
                autoFocus
              />
              <button type="submit" className="sj-btn-outline" disabled={listBusy}>
                Tạo sổ
              </button>
              <button
                type="button"
                className="sj-btn-ghost"
                onClick={() => {
                  setNewListOpen(false)
                  setNewListName('')
                }}
              >
                Hủy
              </button>
            </form>
          )}

          {renamingList && (
            <form className="sj-newlist-form" onSubmit={handleRenameList}>
              <input
                type="text"
                value={renameListName}
                onChange={e => setRenameListName(e.target.value)}
                placeholder="Nhập tên mới cho sổ đi chợ..."
                autoFocus
              />
              <button type="submit" className="sj-btn-outline" disabled={listBusy}>
                Lưu tên
              </button>
              <button
                type="button"
                className="sj-btn-ghost"
                onClick={() => setRenamingList(false)}
              >
                Hủy
              </button>
            </form>
          )}
        </div>

        {/* Ngăn Tủ lạnh (Mở khi cần) */}
        {fridgeOpen && (
          <div className="sj-drawer" ref={fridgeDrawerRef}>
            <div className="sj-drawer-head">
              <div>
                <strong>Tủ lạnh có sẵn</strong>
                <p>Nhập nguyên liệu sẵn có ở nhà (kèm hạn sử dụng nếu có) để tự động đối chiếu khi đi chợ.</p>
              </div>
              <button
                type="button"
                className="sj-icon-close"
                aria-label="Đóng tủ lạnh"
                onClick={() => setFridgeOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form className="sj-fridge-form sj-fridge-form--extended" onSubmit={handleFridgeSubmit}>
              <input
                type="text"
                value={fridgeInput}
                onChange={e => setFridgeInput(e.target.value)}
                placeholder="Ví dụ: tỏi, hành lá, trứng gà..."
                aria-label="Nguyên liệu có sẵn trong tủ lạnh"
              />
              <input
                type="number"
                min="0.1"
                step="0.5"
                className="sj-fridge-qty"
                value={fridgeQty}
                onChange={e => setFridgeQty(e.target.value)}
                placeholder="SL"
                aria-label="Số lượng"
              />
              <select
                className="sj-fridge-unit"
                value={fridgeUnit}
                onChange={e => setFridgeUnit(e.target.value)}
                aria-label="Đơn vị"
              >
                {UNIT_OPTIONS.map(u => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
              <input
                type="date"
                className="sj-fridge-date"
                value={fridgeExpiry}
                onChange={e => setFridgeExpiry(e.target.value)}
                aria-label="Hạn sử dụng (không bắt buộc)"
                title="Hạn sử dụng (không bắt buộc)"
              />
              <button type="submit" className="sj-btn-outline">
                Đánh dấu có sẵn
              </button>
            </form>

            {fridgeDisplayList.length > 0 && (
              <div className="sj-fridge-chips">
                {fridgeDisplayList.map(item => (
                  <span
                    key={item.name}
                    className={`sj-fridge-chip${item.isExpired ? ' is-expired' : item.isSoon ? ' is-soon' : ''}`}
                  >
                    <span>
                      {item.name}
                      {item.rec && item.rec.quantity > 0
                        ? ` (${item.rec.quantity} ${item.rec.unit})`
                        : ''}
                    </span>
                    {item.expiryText && <em className="sj-fridge-exp">{item.expiryText}</em>}
                    <button
                      type="button"
                      aria-label={`Bỏ ${item.name} khỏi tủ lạnh`}
                      onClick={() => removeFridgeItem(item.name)}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Form Thêm nguyên liệu (Inline trong sổ trên Desktop / Bottom Sheet trên Mobile) */}
        {addOpen && (
          <>
            <div
              className="sj-sheet-backdrop"
              aria-hidden="true"
              onClick={() => setAddOpen(false)}
            />
            <form
              className="sj-add-sheet"
              onSubmit={handleAddSubmit}
              role="dialog"
              aria-label="Thêm nguyên liệu"
            >
              <div className="sj-drawer-head">
                <strong>Thêm nguyên liệu mới</strong>
                <button
                  type="button"
                  className="sj-icon-close"
                  aria-label="Đóng"
                  onClick={() => setAddOpen(false)}
                >
                  <X size={17} />
                </button>
              </div>

              <div className="sj-add-fields">
                <div className="sj-field sj-field-name" ref={suggestWrapRef}>
                  <label htmlFor="sj-input-name">Tên nguyên liệu</label>
                  <div className="sj-input-box">
                    <Search size={15} strokeWidth={2} className="sj-input-ico" aria-hidden="true" />
                    <input
                      ref={nameInputRef}
                      id="sj-input-name"
                      type="text"
                      value={itemName}
                      onChange={e => handleNameChange(e.target.value)}
                      onFocus={() => itemName.trim() && setShowSuggestions(true)}
                      placeholder="Ví dụ: Thịt ba chỉ, Cà chua..."
                      autoComplete="off"
                    />
                  </div>

                  {showSuggestions && (suggestLoading || suggestError || suggestions.length > 0) && (
                    <div className="sj-suggest-box" role="listbox">
                      {suggestLoading && (
                        <div className="sj-suggest-status">Đang tìm nguyên liệu…</div>
                      )}
                      {!suggestLoading && suggestError && (
                        <div className="sj-suggest-status is-warn">{suggestError}</div>
                      )}
                      {!suggestLoading &&
                        suggestions.map(s => (
                          <button
                            key={s.ingredient_id}
                            type="button"
                            role="option"
                            className="sj-suggest-row"
                            onClick={() => handlePickSuggestion(s)}
                          >
                            <div>
                              <strong>{s.ingredient_name}</strong>
                              <span>{s.food_group}</span>
                            </div>
                            <small>{s.market_stall}</small>
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                <div className="sj-field">
                  <label htmlFor="sj-input-qty">Số lượng</label>
                  <input
                    id="sj-input-qty"
                    type="text"
                    value={itemQty}
                    onChange={e => setItemQty(e.target.value)}
                    placeholder="1"
                  />
                </div>

                <div className="sj-field">
                  <label htmlFor="sj-input-unit">Đơn vị</label>
                  <select
                    id="sj-input-unit"
                    value={itemUnit}
                    onChange={e => setItemUnit(e.target.value)}
                  >
                    {UNIT_OPTIONS.map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>

                <div className="sj-field">
                  <label htmlFor="sj-input-group">Nhóm</label>
                  <select
                    id="sj-input-group"
                    value={itemGroup}
                    onChange={e => {
                      setItemGroup(e.target.value)
                      setManualGroupPicked(true)
                    }}
                  >
                    {GROCERY_GROUPS.map(g => (
                      <option key={g.key} value={g.key}>{g.label}</option>
                    ))}
                  </select>
                </div>

                <div className="sj-add-submit">
                  <button type="submit" className="sj-btn-primary">
                    <Plus size={15} strokeWidth={2.2} />
                    <span>Thêm</span>
                  </button>
                </div>
              </div>
            </form>
          </>
        )}

        {/* Nội dung chính của Cuốn sổ */}
        {total === 0 ? (
          <div className="sj-empty">
            <h2>Sổ đi chợ đang trống</h2>
            <p>
              Hãy thêm nguyên liệu phát sinh hoặc lấy tự động toàn bộ nguyên liệu từ thực đơn tuần của gia đình.
            </p>
            <div className="sj-empty-actions">
              <button type="button" className="sj-btn-primary" onClick={() => setAddOpen(true)}>
                <Plus size={15} strokeWidth={2} />
                <span>Thêm nguyên liệu</span>
              </button>
              {onNavigate && (
                <button
                  type="button"
                  className="sj-link-action"
                  onClick={() => onNavigate('plan')}
                >
                  <span>Đi tới Lên thực đơn</span>
                  <ArrowRight size={14} strokeWidth={2} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="sj-layout">
            {/* CỘT TRÁI (68%): DANH SÁCH NGUYÊN LIỆU MỞ + ĐÃ MUA */}
            <div className="sj-main-col">
              {activeDishFilter && (
                <div className="sj-active-dish-bar">
                  <span>
                    Đang lọc nguyên liệu cho món <strong>{activeDishFilter.name}</strong>
                  </span>
                  <div className="sj-active-dish-actions">
                    {onShowRecipe && (
                      <button
                        type="button"
                        className="sj-active-dish-recipe"
                        onClick={() => onShowRecipe(activeDishFilter.id)}
                      >
                        Xem công thức
                      </button>
                    )}
                    <button
                      type="button"
                      className="sj-active-dish-clear"
                      onClick={() => setSelectedDishId(null)}
                    >
                      Hiện tất cả
                    </button>
                  </div>
                </div>
              )}

              {visibleGroups.length === 0 ? (
                <div className="sj-all-done">
                  <p>
                    {activeDishFilter
                      ? `Không còn nguyên liệu chưa mua cho món "${activeDishFilter.name}".`
                      : 'Mọi nguyên liệu cần thiết đã được chọn mua xong.'}
                  </p>
                </div>
              ) : (
                <div className="sj-groups">
                  {visibleGroups.map(group => {
                    const isCollapsed = collapsedGroups.has(group.key)
                    return (
                      <section
                        key={group.key}
                        id={`sj-group-${group.key}`}
                        className="sj-group"
                        aria-labelledby={`sj-g-${group.key}`}
                      >
                        <button
                          type="button"
                          className="sj-group-head"
                          onClick={() => toggleGroupCollapse(group.key)}
                          aria-expanded={!isCollapsed}
                        >
                          <span className="sj-group-title-wrap">
                            {isCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                            <h2 id={`sj-g-${group.key}`}>{group.label}</h2>
                          </span>
                          <span className="sj-group-count">{group.items.length} món</span>
                        </button>

                        {!isCollapsed && (
                          <ul className="sj-rows">
                            {group.items.map(item => {
                              const mealRefs = findMealsForIngredient(item.name)
                              const isEditing = editingIdx === item.idx
                              const isConfirmDel = confirmDeleteIdx === item.idx
                              return (
                                <li key={item.idx} className="sj-row">
                                  <div className="sj-row-left">
                                    <button
                                      type="button"
                                      className="sj-check-hit"
                                      onClick={() => handleToggleCheckGroupItem(item, true)}
                                      aria-label={`Đánh dấu đã mua ${item.name}`}
                                    >
                                      <span className="sj-circle" aria-hidden="true" />
                                      <span className="sj-item-name">{item.name}</span>
                                    </button>

                                    {mealRefs.length > 0 && (
                                      <div className="sj-meal-context">
                                        <span>Phục vụ:</span>
                                        {mealRefs.slice(0, 2).map((dish, mIdx) => (
                                          <span key={dish.id}>
                                            {mIdx > 0 && ', '}
                                            {onShowRecipe ? (
                                              <button
                                                type="button"
                                                className="sj-meal-link"
                                                onClick={() => onShowRecipe(dish.id)}
                                              >
                                                {dish.name}
                                              </button>
                                            ) : (
                                              dish.name
                                            )}
                                          </span>
                                        ))}
                                        {mealRefs.length > 2 && <span> +{mealRefs.length - 2} món</span>}
                                      </div>
                                    )}
                                  </div>

                                  <div className="sj-row-right">
                                    {isEditing ? (
                                      <form
                                        className="sj-qty-edit"
                                        onSubmit={e => {
                                          e.preventDefault()
                                          saveEditQty(item)
                                        }}
                                      >
                                        <input
                                          type="text"
                                          autoFocus
                                          value={editingQty}
                                          onChange={e => setEditingQty(e.target.value)}
                                          onKeyDown={e => {
                                            if (e.key === 'Escape') setEditingIdx(null)
                                          }}
                                          aria-label={`Sửa số lượng ${item.name}`}
                                        />
                                        <select
                                          value={editingGroup}
                                          onChange={e => setEditingGroup(e.target.value)}
                                          aria-label={`Đổi nhóm ${item.name}`}
                                        >
                                          {GROCERY_GROUPS.map(g => (
                                            <option key={g.key} value={g.key}>{g.label}</option>
                                          ))}
                                        </select>
                                        <button type="submit" className="sj-qty-save">Lưu</button>
                                        <button
                                          type="button"
                                          className="sj-qty-cancel"
                                          onClick={() => setEditingIdx(null)}
                                        >
                                          Hủy
                                        </button>
                                      </form>
                                    ) : (
                                      <button
                                        type="button"
                                        className="sj-qty-btn"
                                        onClick={() => startEditQty(item)}
                                        title="Bấm để sửa số lượng hoặc nhóm"
                                      >
                                        {item.qty}
                                      </button>
                                    )}

                                    {isConfirmDel ? (
                                      <div className="sj-confirm-del">
                                        <button
                                          type="button"
                                          className="sj-del-yes"
                                          onClick={() => handleConfirmDelete(item)}
                                        >
                                          Xóa?
                                        </button>
                                        <button
                                          type="button"
                                          className="sj-del-no"
                                          onClick={() => setConfirmDeleteIdx(null)}
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        className="sj-del-btn"
                                        onClick={() => {
                                          setConfirmDeleteIdx(item.idx)
                                          setEditingIdx(null)
                                        }}
                                        aria-label={`Xóa ${item.name}`}
                                        title="Xóa nguyên liệu"
                                      >
                                        <Trash2 size={15} strokeWidth={1.8} />
                                      </button>
                                    )}
                                  </div>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </section>
                    )
                  })}
                </div>
              )}

              {/* F. COMPLETED ITEMS ("Đã mua – X nguyên liệu") */}
              {completedItems.length > 0 && (
                <section className="sj-completed" aria-label="Nguyên liệu đã mua">
                  <div className="sj-completed-head">
                    <button
                      type="button"
                      className="sj-completed-toggle"
                      onClick={() => setCompletedOpen(o => !o)}
                      aria-expanded={completedOpen}
                    >
                      {completedOpen ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                      <span>Đã mua – {completedItems.length} nguyên liệu</span>
                    </button>

                    {confirmClearDone ? (
                      <div className="sj-confirm-del">
                        <button type="button" className="sj-del-yes" onClick={handleClearDone}>
                          Xác nhận xóa
                        </button>
                        <button
                          type="button"
                          className="sj-del-no"
                          onClick={() => setConfirmClearDone(false)}
                        >
                          Hủy
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="sj-clear-done"
                        onClick={() => setConfirmClearDone(true)}
                      >
                        Xóa đã mua
                      </button>
                    )}
                  </div>

                  {completedOpen && (
                    <ul className="sj-rows sj-rows--done">
                      {completedItems.map(item => (
                        <li key={item.idx} className="sj-row is-done">
                          <button
                            type="button"
                            className="sj-check-hit"
                            onClick={() => handleToggleCheckGroupItem(item, false)}
                            aria-label={`Bỏ đánh dấu đã mua ${item.name}`}
                          >
                            <span className="sj-circle is-checked" aria-hidden="true">
                              <Check size={12} strokeWidth={2.6} />
                            </span>
                            <span className="sj-done-copy">
                              <strong className="sj-item-name">{item.name}</strong>
                              <small>{item.groupLabel}</small>
                            </span>
                          </button>
                          <span className="sj-done-qty">{item.qty}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}
            </div>

            {/* CỘT PHẢI (32%, STICKY): NGỮ CẢNH HỖ TRỢ ĐI CHỢ */}
            <aside className="sj-side-col" aria-label="Thông tin hỗ trợ đi chợ">
              <div className="sj-side-panel">
                {/* Khối 1: Món ăn trong thực đơn */}
                <div className="sj-side-block">
                  <div className="sj-side-head">
                    <h3>Món ăn trong thực đơn</h3>
                    {menuDishesSummary.length > 0 && (
                      <span>{menuDishesSummary.length} món</span>
                    )}
                  </div>

                  {menuDishesSummary.length > 0 ? (
                    <ul className="sj-side-list">
                      {menuDishesSummary.slice(0, 6).map(dish => {
                        const isActive = selectedDishId === dish.id
                        return (
                          <li key={dish.id}>
                            <button
                              type="button"
                              className={`sj-side-dish-btn${isActive ? ' is-active' : ''}`}
                              onClick={() =>
                                setSelectedDishId(cur => (cur === dish.id ? null : dish.id))
                              }
                            >
                              <span className="sj-side-dish-name">{dish.name}</span>
                              {dish.needCount > 0 && (
                                <span className="sj-side-count">{dish.needCount} món</span>
                              )}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <div className="sj-side-empty">
                      <p>Chưa có món ăn nào từ thực đơn tuần gắn với danh sách.</p>
                      {onNavigate && (
                        <button
                          type="button"
                          className="sj-side-link"
                          onClick={() => onNavigate('plan')}
                        >
                          Mở Lên thực đơn
                          <ArrowRight size={13} strokeWidth={2} />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Khối 2: Đi nhanh theo nhóm */}
                <div className="sj-side-block">
                  <div className="sj-side-head">
                    <h3>Đi nhanh theo nhóm</h3>
                    {remaining > 0 && <span>Còn {remaining}</span>}
                  </div>

                  {nonEmptyGroups.length > 0 ? (
                    <ul className="sj-side-list">
                      {nonEmptyGroups.map(g => (
                        <li key={g.key}>
                          <button
                            type="button"
                            className="sj-side-jump-btn"
                            onClick={() => jumpToGroup(g.key)}
                          >
                            <span>{g.label}</span>
                            <span className="sj-side-count">{g.items.length}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="sj-side-note">Đã chọn mua đủ tất cả các nhóm.</p>
                  )}
                </div>

                {/* Khối 3: Kiểm tra tủ lạnh */}
                <div className="sj-side-block">
                  <div className="sj-side-head">
                    <h3>Kiểm tra tủ lạnh</h3>
                    <span>
                      {expiringCount > 0
                        ? `${fridgeItems.length} món • ${expiringCount} sắp hết hạn`
                        : `${fridgeItems.length} sẵn có`}
                    </span>
                  </div>

                  {fridgeDisplayList.length > 0 ? (
                    <>
                      <p className="sj-side-note">
                        {fridgeMatches.length > 0
                          ? `Có ${fridgeMatches.length} nguyên liệu trùng với sổ đi chợ.`
                          : 'Các nguyên liệu có sẵn sẽ được đối chiếu khi thêm thực đơn.'}
                      </p>
                      <div className="sj-side-chips">
                        {fridgeDisplayList.slice(0, 6).map(fi => (
                          <span
                            key={fi.name}
                            className={`sj-side-chip${fi.isExpired ? ' is-expired' : fi.isSoon ? ' is-soon' : ''}`}
                          >
                            {fi.name}
                            {fi.expiryText ? ` · ${fi.expiryText}` : ''}
                          </span>
                        ))}
                        {fridgeDisplayList.length > 6 && (
                          <span className="sj-side-chip">+{fridgeDisplayList.length - 6}</span>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="sj-side-note">
                      Chưa ghi nhận đồ sẵn ở nhà. Đánh dấu trước để tránh mua trùng.
                    </p>
                  )}

                  <button
                    type="button"
                    className="sj-side-link"
                    onClick={openFridgeQuick}
                  >
                    <Refrigerator size={14} strokeWidth={2} />
                    <span>{fridgeOpen ? 'Đang mở ngăn tủ lạnh' : 'Cập nhật tủ lạnh'}</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </section>
  )
}
