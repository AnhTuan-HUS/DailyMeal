/**
 * @file context/ShoppingContext.jsx
 * @description Context chuyên biệt quản lý Tủ lạnh (`/api/v1/available-ingredients`) và Sổ đi chợ
 * (`/api/v1/shopping-lists`). Tách riêng khỏi `FamilyPlanContext` để thao tác
 * tích/thêm/sửa nguyên liệu không kích hoạt re-render toàn cây React.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { initialIngredients } from '@/data/dishes'
import {
  ingredientsApi,
  availableIngredientsApi,
  shoppingListsApi,
  parseQtyString,
  formatQtyDisplay,
} from '@/services'
import { useAuth } from '@/context/AuthContext'
import { getScopedStorageKey, getUserScopeId } from '@/utils/userStorage'
import { addQuantities, roundQty, subtractFridgeQuantity } from '@/utils/quantityMath'

const ShoppingContext = createContext(null)

const FRIDGE_STORAGE_KEY = 'dm_fridge_items_v1'
const GROCERY_ITEMS_STORAGE_KEY = 'dm_grocery_items_v1'
const GROCERY_CHECKED_STORAGE_KEY = 'dm_grocery_checked_v1'
const ACTIVE_SHOPPING_LIST_KEY = 'dm_active_shopping_list_id_v1'
const AUTO_ADD_FRIDGE_KEY = 'dm_auto_add_to_fridge_v1'

/** Đọc danh sách nguyên liệu cần mua theo `userScope`; tài khoản đã đăng nhập bắt đầu rỗng chờ đồng bộ BE. */
function loadInitialGroceryItems(scope, isAuth) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(GROCERY_ITEMS_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return parsed.filter(it => Array.isArray(it) && String(it[0] || '').trim())
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return isAuth ? [] : initialIngredients
}

/** Đọc tập chỉ số mặt hàng đã đánh dấu mua theo `userScope`. */
function loadInitialGroceryChecked(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(GROCERY_CHECKED_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        return new Set(parsed.map(Number).filter(n => Number.isInteger(n) && n >= 0))
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return new Set()
}

/** Đọc danh sách tên nguyên liệu tủ lạnh đã lưu cục bộ theo `userScope`. */
function loadInitialFridgeItems(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(FRIDGE_STORAGE_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) return parsed.map(x => String(x || '').trim()).filter(Boolean)
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return []
}

/**
 * Provider quản lý trạng thái Đi chợ & Tủ lạnh độc lập, đồng bộ hai chiều với Backend.
 *
 * @param {{ children: import('react').ReactNode }} props
 * @returns {JSX.Element}
 */
export function ShoppingProvider({ children }) {
  const { user, isAuthenticated } = useAuth()
  const userScope = getUserScopeId(user)

  const [fridgeItems, setFridgeItems] = useState(() => loadInitialFridgeItems(userScope))
  const [fridgeRecords, setFridgeRecords] = useState([])
  const [fridgeSyncStatus, setFridgeSyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
  const [shoppingLists, setShoppingLists] = useState([])
  const [activeShoppingListId, setActiveShoppingListId] = useState(() => {
    try {
      const raw = Number(localStorage.getItem(getScopedStorageKey(ACTIVE_SHOPPING_LIST_KEY, userScope)))
      return Number.isInteger(raw) && raw > 0 ? raw : null
    } catch {
      return null
    }
  })
  const [activeShoppingList, setActiveShoppingList] = useState(null)
  const [shoppingSyncStatus, setShoppingSyncStatus] = useState(() => (isAuthenticated ? 'syncing' : 'local'))
  const [autoAddPurchasedToFridge, setAutoAddPurchasedToFridge] = useState(() => {
    try {
      const raw = localStorage.getItem(getScopedStorageKey(AUTO_ADD_FRIDGE_KEY, userScope))
      return raw === null ? true : raw === '1'
    } catch {
      return true
    }
  })
  const [ingredients, setIngredients] = useState(() => loadInitialGroceryItems(userScope, isAuthenticated))
  const [checked, setChecked] = useState(() => loadInitialGroceryChecked(userScope))

  // Ref lưu đệm ID nguyên liệu & trạng thái hiện hành để đồng bộ bất đồng bộ không bị lệch closure
  const ingredientIdCacheRef = useRef(new Map())
  const activeShoppingListIdRef = useRef(activeShoppingListId)
  const ingredientsRef = useRef(ingredients)
  const checkedRef = useRef(checked)
  const fridgeRecordsRef = useRef(fridgeRecords)

  useEffect(() => {
    activeShoppingListIdRef.current = activeShoppingListId
    try {
      const key = getScopedStorageKey(ACTIVE_SHOPPING_LIST_KEY, userScope)
      if (activeShoppingListId) localStorage.setItem(key, String(activeShoppingListId))
      else localStorage.removeItem(key)
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [activeShoppingListId, userScope])

  useEffect(() => {
    ingredientsRef.current = ingredients
  }, [ingredients])

  useEffect(() => {
    checkedRef.current = checked
  }, [checked])

  useEffect(() => {
    fridgeRecordsRef.current = fridgeRecords
  }, [fridgeRecords])

  useEffect(() => {
    try {
      localStorage.setItem(
        getScopedStorageKey(AUTO_ADD_FRIDGE_KEY, userScope),
        autoAddPurchasedToFridge ? '1' : '0'
      )
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [autoAddPurchasedToFridge, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(FRIDGE_STORAGE_KEY, userScope), JSON.stringify(fridgeItems))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [fridgeItems, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(getScopedStorageKey(GROCERY_ITEMS_STORAGE_KEY, userScope), JSON.stringify(ingredients))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [ingredients, userScope])

  useEffect(() => {
    try {
      localStorage.setItem(
        getScopedStorageKey(GROCERY_CHECKED_STORAGE_KEY, userScope),
        JSON.stringify(Array.from(checked))
      )
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [checked, userScope])

  /**
   * Tra cứu `ingredient_id` thật trong bảng `ingredient` theo tên nguyên liệu (kèm cache nội bộ).
   * Dùng chung khi thêm vào Tủ lạnh (`/api/v1/available-ingredients`) và Đi chợ (`/api/v1/shopping-lists`).
   */
  const resolveIngredientId = useCallback(async (rawName, knownId = null) => {
    const numKnown = Number(knownId)
    if (Number.isInteger(numKnown) && numKnown > 0) return numKnown

    const clean = String(rawName || '').trim()
    if (!clean) return null
    const key = clean.toLowerCase()
    if (ingredientIdCacheRef.current.has(key)) {
      return ingredientIdCacheRef.current.get(key)
    }

    // Ưu tiên tìm trong tủ lạnh đã đồng bộ trước khi gọi API
    const fromFridge = fridgeRecordsRef.current.find(
      r => String(r?.ingredient_name || '').trim().toLowerCase() === key && r?.ingredient_id
    )
    if (fromFridge?.ingredient_id) {
      ingredientIdCacheRef.current.set(key, Number(fromFridge.ingredient_id))
      return Number(fromFridge.ingredient_id)
    }

    try {
      const { items } = await ingredientsApi.list({ q: clean, limit: 8 })
      if (!Array.isArray(items) || items.length === 0) return null
      const exact = items.find(it => String(it?.ingredient_name || '').trim().toLowerCase() === key)
      const picked = exact || items[0]
      const resolved = Number(picked?.ingredient_id)
      if (Number.isInteger(resolved) && resolved > 0) {
        ingredientIdCacheRef.current.set(key, resolved)
        return resolved
      }
    } catch {
      // Bỏ qua lỗi mạng khi tra cứu ID nguyên liệu
    }
    return null
  }, [])

  /** Nạp lại danh sách thực phẩm sẵn có trong tủ lạnh từ Backend `/api/v1/available-ingredients`. */
  const reloadFridge = useCallback(async () => {
    if (!isAuthenticated) {
      setFridgeSyncStatus('local')
      return []
    }
    setFridgeSyncStatus('syncing')
    try {
      const records = await availableIngredientsApi.list()
      setFridgeRecords(records)
      setFridgeItems(records.map(r => r.ingredient_name).filter(Boolean))
      records.forEach(r => {
        if (r.ingredient_name && r.ingredient_id) {
          ingredientIdCacheRef.current.set(r.ingredient_name.toLowerCase(), r.ingredient_id)
        }
      })
      setFridgeSyncStatus('synced')
      return records
    } catch {
      setFridgeSyncStatus('local')
      return []
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) return undefined
    let active = true
    Promise.resolve().then(() => {
      if (active) reloadFridge()
    })
    return () => {
      active = false
    }
  }, [isAuthenticated, reloadFridge])

  /** Đồng bộ dữ liệu chi tiết một `ShoppingListDetailOut` từ Backend vào trạng thái `ingredients` & `checked`. */
  const hydrateShoppingDetail = useCallback(detail => {
    if (!detail) return
    setActiveShoppingList(detail)
    setActiveShoppingListId(detail.shopping_list_id)
    const serverItems = Array.isArray(detail.items) ? detail.items : []
    const nextTuples = []
    const nextChecked = new Set()
    serverItems.forEach((it, idx) => {
      const name = String(it.ingredient_name || '').trim()
      if (!name) return
      const qtyStr = formatQtyDisplay(it.quantity, it.unit)
      const stall = it.market_stall || 'Khác'
      nextTuples.push([name, qtyStr, stall, Number(it.ingredient_id)])
      if (it.is_purchased) nextChecked.add(idx)
      if (it.ingredient_id) {
        ingredientIdCacheRef.current.set(name.toLowerCase(), Number(it.ingredient_id))
      }
    })
    setIngredients(nextTuples)
    setChecked(nextChecked)
  }, [])

  /** Nạp lại danh sách các đợt đi chợ từ Backend `/api/v1/shopping-lists` và chi tiết đợt đang chọn. */
  const reloadShoppingLists = useCallback(
    async (preferredListId = null) => {
      if (!isAuthenticated) {
        setShoppingSyncStatus('local')
        return null
      }
      setShoppingSyncStatus('syncing')
      try {
        const { items: lists } = await shoppingListsApi.list({ page: 1, limit: 30 })
        setShoppingLists(lists)
        if (lists.length === 0) {
          setActiveShoppingList(null)
          setActiveShoppingListId(null)
          setIngredients([])
          setChecked(new Set())
          setShoppingSyncStatus('synced')
          return null
        }
        const targetId =
          (preferredListId && lists.some(l => l.shopping_list_id === preferredListId) && preferredListId) ||
          (activeShoppingListIdRef.current &&
            lists.some(l => l.shopping_list_id === activeShoppingListIdRef.current) &&
            activeShoppingListIdRef.current) ||
          lists[0].shopping_list_id

        const detail = await shoppingListsApi.get(targetId)
        hydrateShoppingDetail(detail)
        setShoppingSyncStatus('synced')
        return detail
      } catch {
        setShoppingSyncStatus('local')
        return null
      }
    },
    [isAuthenticated, hydrateShoppingDetail]
  )

  useEffect(() => {
    if (!isAuthenticated) return undefined
    let active = true
    Promise.resolve().then(() => {
      if (active) reloadShoppingLists()
    })
    return () => {
      active = false
    }
  }, [isAuthenticated, reloadShoppingLists])

  /** Đảm bảo người dùng đã có ít nhất một danh sách đi chợ đang hoạt động trên Backend trước khi thêm mặt hàng. */
  const ensureActiveShoppingListId = useCallback(async () => {
    if (!isAuthenticated) return null
    if (activeShoppingListIdRef.current) return activeShoppingListIdRef.current
    try {
      const { items: lists } = await shoppingListsApi.list({ page: 1, limit: 10 })
      if (lists.length > 0) {
        const firstId = lists[0].shopping_list_id
        setShoppingLists(lists)
        setActiveShoppingListId(firstId)
        activeShoppingListIdRef.current = firstId
        return firstId
      }
      const created = await shoppingListsApi.create({ list_name: 'Sổ đi chợ gia đình' })
      if (created?.shopping_list_id) {
        setShoppingLists([created])
        setActiveShoppingListId(created.shopping_list_id)
        activeShoppingListIdRef.current = created.shopping_list_id
        return created.shopping_list_id
      }
    } catch {
      setShoppingSyncStatus('local')
    }
    return null
  }, [isAuthenticated])

  const selectShoppingList = useCallback(
    async listId => {
      if (!isAuthenticated || !listId) return null
      setShoppingSyncStatus('syncing')
      try {
        const detail = await shoppingListsApi.get(listId)
        hydrateShoppingDetail(detail)
        setShoppingSyncStatus('synced')
        return detail
      } catch (err) {
        setShoppingSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated, hydrateShoppingDetail]
  )

  const createShoppingList = useCallback(
    async listName => {
      if (!isAuthenticated) return null
      setShoppingSyncStatus('syncing')
      try {
        const created = await shoppingListsApi.create({ list_name: listName || 'Sổ đi chợ mới' })
        await reloadShoppingLists(created?.shopping_list_id)
        return created
      } catch (err) {
        setShoppingSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated, reloadShoppingLists]
  )

  const renameShoppingList = useCallback(
    async (listId, listName) => {
      if (!isAuthenticated || !listId) return null
      setShoppingSyncStatus('syncing')
      try {
        const updated = await shoppingListsApi.update(listId, { list_name: listName })
        await reloadShoppingLists(listId)
        return updated
      } catch (err) {
        setShoppingSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated, reloadShoppingLists]
  )

  const deleteShoppingList = useCallback(
    async listId => {
      if (!isAuthenticated || !listId) return
      setShoppingSyncStatus('syncing')
      try {
        await shoppingListsApi.remove(listId)
        if (activeShoppingListIdRef.current === listId) {
          activeShoppingListIdRef.current = null
          setActiveShoppingListId(null)
        }
        await reloadShoppingLists()
      } catch (err) {
        setShoppingSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated, reloadShoppingLists]
  )

  /**
   * Thêm hoặc cập nhật một thực phẩm trong tủ lạnh (đồng bộ trực tiếp `POST/PUT /api/v1/available-ingredients`).
   * Tự xử lý trùng lặp `409 Conflict` bằng cách chuyển sang cập nhật số lượng/đơn vị,
   * và trả về kết quả rõ ràng để giao diện hiển thị đúng thông báo.
   *
   * @param {string} rawName - Tên nguyên liệu.
   * @param {{ ingredient_id?: number|null, quantity?: number, unit?: string }} [options]
   * @returns {Promise<{ ok: boolean, record?: object, updated?: boolean, reason?: string, message?: string }>}
   */
  const addFridgeItem = useCallback(
    async (rawName, options = {}) => {
      const clean = String(rawName || '').trim()
      if (!clean) return { ok: false, reason: 'empty', message: 'Tên nguyên liệu không được để trống.' }

      const qtyRaw = options.quantity !== undefined ? Number(options.quantity) : 1
      const qty = Number.isFinite(qtyRaw) && qtyRaw >= 0 ? qtyRaw : 1
      const unit = String(options.unit || 'phần').trim() || 'phần'
      const key = clean.toLowerCase()

      // Chế độ khách chưa đăng nhập: lưu cục bộ
      if (!isAuthenticated) {
        setFridgeItems(prev => (prev.some(item => item.toLowerCase() === key) ? prev : [clean, ...prev]))
        return { ok: true, record: { ingredient_name: clean, quantity: qty, unit } }
      }

      setFridgeSyncStatus('syncing')
      try {
        const ingId = await resolveIngredientId(clean, options.ingredient_id)
        if (!ingId) {
          setFridgeSyncStatus('synced')
          return {
            ok: false,
            reason: 'not_found',
            message: `Không tìm thấy "${clean}" trong danh mục nguyên liệu. Vui lòng chọn từ gợi ý.`,
          }
        }

        const existing = fridgeRecordsRef.current.find(r => r.ingredient_id === ingId)
        let wasUpdated = Boolean(existing)
        let savedRecord = null

        if (existing) {
          savedRecord = await availableIngredientsApi.update(ingId, { quantity: qty, unit })
        } else {
          try {
            savedRecord = await availableIngredientsApi.create({
              ingredient_id: ingId,
              quantity: qty,
              unit,
            })
          } catch (err) {
            // Nếu nguyên liệu đã tồn tại trên DB (409) do cache chưa cập nhật -> chuyển sang PUT cập nhật
            if (err?.status === 409) {
              wasUpdated = true
              savedRecord = await availableIngredientsApi.update(ingId, { quantity: qty, unit })
            } else {
              throw err
            }
          }
        }

        if (savedRecord) {
          setFridgeRecords(prev => {
            const exists = prev.some(r => r.ingredient_id === savedRecord.ingredient_id)
            return exists
              ? prev.map(r => (r.ingredient_id === savedRecord.ingredient_id ? savedRecord : r))
              : [savedRecord, ...prev]
          })
          setFridgeItems(prev => {
            const nameKey = savedRecord.ingredient_name.toLowerCase()
            const filtered = prev.filter(x => x.toLowerCase() !== key && x.toLowerCase() !== nameKey)
            return [savedRecord.ingredient_name, ...filtered]
          })
        }

        setFridgeSyncStatus('synced')
        return { ok: true, record: savedRecord, updated: wasUpdated }
      } catch (err) {
        setFridgeSyncStatus('local')
        return {
          ok: false,
          reason: 'error',
          message: err?.message || 'Không thể lưu nguyên liệu vào tủ lạnh lúc này.',
        }
      }
    },
    [isAuthenticated, resolveIngredientId]
  )

  /** Cập nhật số lượng, đơn vị hoặc hạn sử dụng thực phẩm trong tủ lạnh (`PUT /api/v1/available-ingredients/{id}`). */
  const updateFridgeItem = useCallback(
    async (ingredientId, patch = {}) => {
      const id = Number(ingredientId)
      if (!Number.isInteger(id) || id <= 0) return null
      if (!isAuthenticated) return null
      setFridgeSyncStatus('syncing')
      try {
        const updated = await availableIngredientsApi.update(id, patch)
        if (updated) {
          setFridgeRecords(prev => prev.map(r => (r.ingredient_id === id ? updated : r)))
        }
        setFridgeSyncStatus('synced')
        return updated
      } catch (err) {
        setFridgeSyncStatus('local')
        throw err
      }
    },
    [isAuthenticated]
  )

  /** Xóa thực phẩm khỏi tủ lạnh theo tên hoặc `ingredient_id` (`DELETE /api/v1/available-ingredients/{id}`). */
  const removeFridgeItem = useCallback(
    async rawNameOrId => {
      const asNum = Number(rawNameOrId)
      const byId = Number.isInteger(asNum) && asNum > 0
      const targetRecord = byId
        ? fridgeRecordsRef.current.find(r => r.ingredient_id === asNum)
        : fridgeRecordsRef.current.find(
            r => String(r.ingredient_name || '').trim().toLowerCase() === String(rawNameOrId || '').trim().toLowerCase()
          )

      const key = String(targetRecord?.ingredient_name || rawNameOrId || '').trim().toLowerCase()
      setFridgeItems(prev => prev.filter(item => item.toLowerCase() !== key))
      if (targetRecord?.ingredient_id) {
        setFridgeRecords(prev => prev.filter(r => r.ingredient_id !== targetRecord.ingredient_id))
      }

      if (isAuthenticated && (targetRecord?.ingredient_id || byId)) {
        const delId = targetRecord?.ingredient_id || asNum
        setFridgeSyncStatus('syncing')
        try {
          await availableIngredientsApi.remove(delId)
          setFridgeSyncStatus('synced')
          return true
        } catch {
          // Khôi phục lại danh sách thật từ máy chủ nếu xóa thất bại
          await reloadFridge()
          return false
        }
      }
      return true
    },
    [isAuthenticated, reloadFridge]
  )

  /** Bật/tắt nhanh trạng thái có sẵn trong tủ lạnh (đồng bộ trực tiếp với `/api/v1/available-ingredients`). */
  const toggleFridgeItem = useCallback(
    (rawName, options = {}) => {
      const clean = String(rawName || '').trim()
      if (!clean) return false
      const key = clean.toLowerCase()
      const exists = fridgeItems.some(item => item.toLowerCase() === key)
      if (exists) {
        removeFridgeItem(clean)
        return false
      }
      addFridgeItem(clean, options)
      return true
    },
    [fridgeItems, addFridgeItem, removeFridgeItem]
  )

  /**
   * Đánh dấu đã mua / chưa mua một nguyên liệu trong giỏ đi chợ.
   * Cập nhật ngay bộ đếm `purchased_items` trên `shoppingLists`, sau đó gọi `PATCH .../purchase`
   * và đồng bộ lại metadata danh sách + Tủ lạnh (nếu bật `autoAddToFridge`).
   */
  const checkIngredient = useCallback(
    (idx, val, options = {}) => {
      const isPurchased = Boolean(val)
      const nextChecked = new Set(checkedRef.current)
      if (isPurchased) nextChecked.add(idx)
      else nextChecked.delete(idx)
      checkedRef.current = nextChecked
      setChecked(nextChecked)

      const listId = activeShoppingListIdRef.current
      const targetTuple = ingredientsRef.current[idx]
      const rawIngId = Number(targetTuple?.[3])

      if (listId) {
        const nextPurchasedCount = nextChecked.size
        const currentTotalCount = ingredientsRef.current.length
        setShoppingLists(prev =>
          prev.map(list =>
            list.shopping_list_id === listId
              ? {
                  ...list,
                  purchased_items: nextPurchasedCount,
                  total_items: Math.max(Number(list.total_items) || 0, currentTotalCount),
                }
              : list
          )
        )
        if (Number.isInteger(rawIngId) && rawIngId > 0) {
          setActiveShoppingList(prev =>
            prev && prev.shopping_list_id === listId && Array.isArray(prev.items)
              ? {
                  ...prev,
                  items: prev.items.map(it =>
                    Number(it.ingredient_id) === rawIngId ? { ...it, is_purchased: isPurchased } : it
                  ),
                }
              : prev
          )
        }
      }

      if (isAuthenticated && listId && targetTuple?.[0]) {
        const autoAdd =
          options.autoAddToFridge !== undefined ? Boolean(options.autoAddToFridge) : autoAddPurchasedToFridge

        ;(async () => {
          try {
            const resolvedIngId =
              Number.isInteger(rawIngId) && rawIngId > 0
                ? rawIngId
                : await resolveIngredientId(targetTuple[0])

            if (!resolvedIngId) {
              setShoppingSyncStatus('local')
              return
            }

            await shoppingListsApi.setPurchaseStatus(listId, resolvedIngId, {
              is_purchased: isPurchased,
              auto_add_to_fridge: isPurchased && autoAdd,
            })

            setShoppingSyncStatus('synced')

            const { items: refreshedLists } = await shoppingListsApi
              .list({ page: 1, limit: 30 })
              .catch(() => ({ items: null }))
            if (Array.isArray(refreshedLists)) {
              setShoppingLists(refreshedLists)
            }

            if (isPurchased && autoAdd) {
              reloadFridge()
            }
          } catch {
            setShoppingSyncStatus('local')
          }
        })()
      }
    },
    [isAuthenticated, autoAddPurchasedToFridge, reloadFridge, resolveIngredientId]
  )

  /** Thêm một nguyên liệu cần mua vào sổ đi chợ (đồng bộ `POST /api/v1/shopping-lists/{id}/items`). */
  const addIngredient = useCallback(
    (name, qty = '1 phần', marketStall, ingredientId = null) => {
      const cleanName = String(name || '').trim()
      if (!cleanName) return
      const tuple = ingredientId
        ? [cleanName, qty, marketStall || 'Khác', Number(ingredientId)]
        : marketStall
          ? [cleanName, qty, marketStall]
          : [cleanName, qty]
      setIngredients(prev => [...prev, tuple])

      if (isAuthenticated) {
        setShoppingSyncStatus('syncing')
        Promise.all([ensureActiveShoppingListId(), resolveIngredientId(cleanName, ingredientId)])
          .then(async ([listId, resolvedIngId]) => {
            if (!listId || !resolvedIngId) {
              setShoppingSyncStatus('local')
              return
            }
            const { quantity, unit } = parseQtyString(qty)
            try {
              await shoppingListsApi.addItem(listId, {
                ingredient_id: resolvedIngId,
                quantity,
                unit,
              })
            } catch (err) {
              if (err?.status === 409) {
                await shoppingListsApi.updateItem(listId, resolvedIngId, { quantity, unit })
              } else {
                throw err
              }
            }
            await reloadShoppingLists(listId)
          })
          .catch(() => setShoppingSyncStatus('local'))
      }
    },
    [isAuthenticated, ensureActiveShoppingListId, resolveIngredientId, reloadShoppingLists]
  )

  /**
   * Thêm hàng loạt nguyên liệu của món ăn / thực đơn vào giỏ Đi chợ chuẩn xác như Backend:
   *   1. Cộng dồn các nguyên liệu trùng nhau ngay trong đợt đẩy (hỗ trợ `kg ↔ g`, `l / lít ↔ ml`).
   *   2. Trừ đúng định lượng đang có trong Tủ lạnh (`fridgeRecords`):
   *      - Tủ lạnh đủ (`>=` cần) -> bỏ qua (`skippedFromFridge++`).
   *      - Tủ lạnh có một phần (`<` cần) -> chỉ mua phần còn thiếu (`reducedFromFridge++`).
   *   3. Cộng dồn khối lượng nếu nguyên liệu đã có sẵn (chưa mua) trong Sổ Đi chợ
   *      và đồng bộ trực tiếp lên Backend `/api/v1/shopping-lists/{id}/items`.
   *
   * @param {Array<string|object>} rawList
   * @returns {{ addedCount: number, mergedCount: number, reducedFromFridge: number, skippedFromFridge: number }}
   */
  const addBulkIngredients = useCallback(
    rawList => {
      if (!Array.isArray(rawList) || rawList.length === 0) {
        return { addedCount: 0, mergedCount: 0, reducedFromFridge: 0, skippedFromFridge: 0 }
      }

      // Bước 1: Chuẩn hóa & cộng dồn các dòng trùng nguyên liệu trong cùng `rawList`
      const aggregated = []
      const aggByKey = new Map()

      rawList.forEach(entry => {
        if (!entry) return
        let name = ''
        let quantity = 1
        let unit = 'g'
        let stall = undefined
        let ingId = null

        if (typeof entry === 'string') {
          const trimmed = entry.trim()
          const m = trimmed.match(/^([\d.,]+\s*\S+)\s+(.+)$/)
          if (m) {
            const parsed = parseQtyString(m[1].trim())
            quantity = parsed.quantity
            unit = parsed.unit
            name = m[2].trim()
          } else {
            name = trimmed
            quantity = 1
            unit = 'phần'
          }
        } else if (typeof entry === 'object') {
          name = String(entry.ingredient_name || entry.name || '').trim()
          const qNum = Number(entry.quantity)
          quantity = Number.isFinite(qNum) && qNum > 0 ? roundQty(qNum) : 1
          unit = String(entry.unit || '').trim() || 'g'
          stall = entry.market_stall
          const rawId = Number(entry.ingredient_id)
          if (Number.isInteger(rawId) && rawId > 0) ingId = rawId
        }

        if (!name) return
        const lowerName = name.toLowerCase()
        const lookupKey = ingId ? `id:${ingId}` : `name:${lowerName}`
        const existingAgg = aggByKey.get(lookupKey) || aggByKey.get(`name:${lowerName}`)

        if (existingAgg) {
          const summed = addQuantities(existingAgg.quantity, existingAgg.unit, quantity, unit)
          if (summed) {
            existingAgg.quantity = summed.quantity
            existingAgg.unit = summed.unit
            if (!existingAgg.ingId && ingId) existingAgg.ingId = ingId
            if (!existingAgg.stall && stall) existingAgg.stall = stall
            return
          }
        }

        const item = { name, lowerName, ingId, quantity, unit, stall }
        aggregated.push(item)
        aggByKey.set(lookupKey, item)
        if (!aggByKey.has(`name:${lowerName}`)) aggByKey.set(`name:${lowerName}`, item)
      })

      // Bước 2: Tạo bảng số dư Tủ lạnh tạm để trừ đúng định lượng (không trừ đúp cùng 1 tồn kho)
      const fridgeById = new Map()
      const fridgeByName = new Map()
      fridgeRecordsRef.current.forEach(rec => {
        if (!rec) return
        const bal = {
          quantity: Number(rec.quantity ?? 0),
          unit: String(rec.unit || 'g').trim() || 'g',
        }
        const recId = Number(rec.ingredient_id)
        const recName = String(rec.ingredient_name || '').trim().toLowerCase()
        if (Number.isInteger(recId) && recId > 0) fridgeById.set(recId, bal)
        if (recName) fridgeByName.set(recName, bal)
      })

      // Fallback chế độ khách chưa đăng nhập (chỉ lưu tên trong localStorage)
      const guestFridgeNames =
        !isAuthenticated && fridgeRecordsRef.current.length === 0
          ? new Set(fridgeItems.map(f => String(f || '').toLowerCase().trim()).filter(Boolean))
          : null

      const remainingToBuy = []
      let skippedFromFridge = 0
      let reducedFromFridge = 0

      aggregated.forEach(item => {
        const fridgeBal =
          (item.ingId && fridgeById.get(item.ingId)) || fridgeByName.get(item.lowerName) || null

        if (fridgeBal) {
          const diff = subtractFridgeQuantity(item.quantity, item.unit, fridgeBal.quantity, fridgeBal.unit)
          if (diff.compatible) {
            fridgeBal.quantity = diff.remainingFridgeQty
            if (diff.coveredFully) {
              skippedFromFridge++
              return
            }
            if (diff.reduced) {
              item.quantity = diff.remainingQty
              item.unit = diff.unit
              reducedFromFridge++
            }
          }
        } else if (guestFridgeNames && guestFridgeNames.size > 0) {
          const inGuestFridge =
            guestFridgeNames.has(item.lowerName) ||
            (item.lowerName.length >= 3 &&
              Array.from(guestFridgeNames).some(
                fk => fk.length >= 3 && (item.lowerName.includes(fk) || fk.includes(item.lowerName))
              ))
          if (inGuestFridge) {
            skippedFromFridge++
            return
          }
        }

        remainingToBuy.push(item)
      })

      // Bước 3: Cộng dồn vào Sổ Đi chợ hiện tại nếu đã có, hoặc thêm dòng mới
      const nextIngredients = ingredientsRef.current.map(tuple => [...tuple])
      const nextChecked = new Set(checkedRef.current)
      const syncPayloads = []
      let addedCount = 0
      let mergedCount = 0

      remainingToBuy.forEach(item => {
        const existingIdx = nextIngredients.findIndex(tuple => {
          const tId = Number(tuple?.[3])
          if (item.ingId && Number.isInteger(tId) && tId === item.ingId) return true
          return String(tuple?.[0] || '').trim().toLowerCase() === item.lowerName
        })

        if (existingIdx !== -1) {
          const existingTuple = nextIngredients[existingIdx]
          const existingId = Number(existingTuple?.[3]) || item.ingId || null
          const existingStall = existingTuple?.[2] || item.stall || 'Khác'
          const wasPurchased = nextChecked.has(existingIdx)

          if (wasPurchased) {
            // Đợt cũ đã mua xong -> mở lại dòng này với đúng định lượng mới cần mua thêm
            const qtyDisplay = formatQtyDisplay(item.quantity, item.unit)
            nextIngredients[existingIdx] = existingId
              ? [existingTuple[0], qtyDisplay, existingStall, existingId]
              : [existingTuple[0], qtyDisplay, existingStall]
            nextChecked.delete(existingIdx)
            addedCount++
            syncPayloads.push({
              name: existingTuple[0],
              ingId: existingId,
              quantity: item.quantity,
              unit: item.unit,
              unpurchase: true,
            })
            return
          }

          // Chưa mua -> cộng dồn khối lượng nếu cùng hệ đơn vị (`g ↔ kg`, `ml ↔ lít`, hoặc cùng đơn vị)
          const parsedExisting = parseQtyString(existingTuple[1])
          const combined = addQuantities(parsedExisting.quantity, parsedExisting.unit, item.quantity, item.unit)

          if (combined) {
            const qtyDisplay = formatQtyDisplay(combined.quantity, combined.unit)
            nextIngredients[existingIdx] = existingId
              ? [existingTuple[0], qtyDisplay, existingStall, existingId]
              : [existingTuple[0], qtyDisplay, existingStall]
            mergedCount++
            syncPayloads.push({
              name: existingTuple[0],
              ingId: existingId,
              quantity: combined.quantity,
              unit: combined.unit,
              unpurchase: false,
            })
            return
          }
        }

        // Chưa có trong sổ (hoặc khác hệ đơn vị không quy đổi được) -> thêm dòng mới
        const qtyDisplay = formatQtyDisplay(item.quantity, item.unit)
        nextIngredients.push(
          item.ingId
            ? [item.name, qtyDisplay, item.stall || 'Khác', item.ingId]
            : item.stall
              ? [item.name, qtyDisplay, item.stall]
              : [item.name, qtyDisplay]
        )
        addedCount++
        syncPayloads.push({
          name: item.name,
          ingId: item.ingId,
          quantity: item.quantity,
          unit: item.unit,
          unpurchase: false,
        })
      })

      if (addedCount > 0 || mergedCount > 0) {
        ingredientsRef.current = nextIngredients
        checkedRef.current = nextChecked
        setIngredients(nextIngredients)
        setChecked(nextChecked)
      }

      if (isAuthenticated && syncPayloads.length > 0) {
        setShoppingSyncStatus('syncing')
        ensureActiveShoppingListId()
          .then(async listId => {
            if (!listId) return
            await Promise.allSettled(
              syncPayloads.map(async item => {
                const resolvedId = await resolveIngredientId(item.name, item.ingId)
                if (!resolvedId) return
                try {
                  await shoppingListsApi.addItem(listId, {
                    ingredient_id: resolvedId,
                    quantity: item.quantity,
                    unit: item.unit,
                  })
                } catch (err) {
                  if (err?.status === 409) {
                    await shoppingListsApi.updateItem(listId, resolvedId, {
                      quantity: item.quantity,
                      unit: item.unit,
                    })
                  }
                }
                if (item.unpurchase) {
                  await shoppingListsApi
                    .setPurchaseStatus(listId, resolvedId, {
                      is_purchased: false,
                      auto_add_to_fridge: false,
                    })
                    .catch(() => null)
                }
              })
            )
            await reloadShoppingLists(listId)
          })
          .catch(() => setShoppingSyncStatus('local'))
      }

      return { addedCount, mergedCount, reducedFromFridge, skippedFromFridge }
    },
    [fridgeItems, isAuthenticated, ensureActiveShoppingListId, resolveIngredientId, reloadShoppingLists]
  )

  /** Chỉnh sửa số lượng / nhóm mặt hàng trong giỏ đi chợ (`PUT /api/v1/shopping-lists/{id}/items/{ingredient_id}`). */
  const updateIngredient = useCallback(
    (idx, patch = {}) => {
      const targetTuple = ingredientsRef.current[idx]
      const nextQtyText = patch.qty !== undefined ? String(patch.qty).trim() || '1 phần' : targetTuple?.[1]
      setIngredients(prev =>
        prev.map((item, i) => {
          if (i !== idx) return item
          const nextName = patch.name !== undefined ? String(patch.name).trim() || item[0] : item[0]
          const nextQty = patch.qty !== undefined ? String(patch.qty).trim() || '1 phần' : item[1]
          const nextGroup = patch.marketStall !== undefined ? patch.marketStall : item[2]
          const ingId = item[3]
          if (ingId) return [nextName, nextQty, nextGroup || 'Khác', ingId]
          return nextGroup ? [nextName, nextQty, nextGroup] : [nextName, nextQty]
        })
      )

      if (isAuthenticated) {
        const listId = activeShoppingListIdRef.current
        const ingId = Number(targetTuple?.[3])
        if (listId && Number.isInteger(ingId) && ingId > 0) {
          const { quantity, unit } = parseQtyString(nextQtyText)
          shoppingListsApi
            .updateItem(listId, ingId, { quantity, unit })
            .then(() => setShoppingSyncStatus('synced'))
            .catch(() => setShoppingSyncStatus('local'))
        }
      }
    },
    [isAuthenticated]
  )

  /** Xóa nguyên liệu khỏi danh sách đi chợ (`DELETE /api/v1/shopping-lists/{id}/items/{ingredient_id}`). */
  const removeIngredient = useCallback(
    idx => {
      const targetTuple = ingredientsRef.current[idx]
      setIngredients(prev => prev.filter((_, i) => i !== idx))
      setChecked(prev => {
        const next = new Set()
        prev.forEach(i => {
          if (i < idx) next.add(i)
          else if (i > idx) next.add(i - 1)
        })
        return next
      })

      if (isAuthenticated) {
        const listId = activeShoppingListIdRef.current
        const ingId = Number(targetTuple?.[3])
        if (listId && Number.isInteger(ingId) && ingId > 0) {
          shoppingListsApi
            .removeItem(listId, ingId)
            .then(() => setShoppingSyncStatus('synced'))
            .catch(() => setShoppingSyncStatus('local'))
        }
      }
    },
    [isAuthenticated]
  )

  /** Dọn sạch toàn bộ các mặt hàng đã đánh dấu mua trong sổ đi chợ (đồng bộ xóa trên Backend). */
  const clearChecked = useCallback(() => {
    const toRemoveIds = []
    ingredientsRef.current.forEach((item, idx) => {
      if (checkedRef.current.has(idx) && Number.isInteger(Number(item?.[3]))) {
        toRemoveIds.push(Number(item[3]))
      }
    })
    setIngredients(prev => prev.filter((_, i) => !checked.has(i)))
    setChecked(new Set())

    if (isAuthenticated && activeShoppingListIdRef.current && toRemoveIds.length > 0) {
      const listId = activeShoppingListIdRef.current
      Promise.allSettled(toRemoveIds.map(ingId => shoppingListsApi.removeItem(listId, ingId)))
        .then(() => reloadShoppingLists(listId))
        .catch(() => setShoppingSyncStatus('local'))
    }
  }, [checked, isAuthenticated, reloadShoppingLists])

  /**
   * Xóa toàn bộ nguyên liệu hiện có trong sổ đi chợ (cả chưa mua lẫn đã mua)
   * và đồng bộ xóa toàn bộ mặt hàng trong danh sách đang hoạt động trên Backend.
   */
  const clearAllIngredients = useCallback(async () => {
    const idSet = new Set()
    ingredientsRef.current.forEach(item => {
      const ingId = Number(item?.[3])
      if (Number.isInteger(ingId) && ingId > 0) idSet.add(ingId)
    })
    if (Array.isArray(activeShoppingList?.items)) {
      activeShoppingList.items.forEach(it => {
        const ingId = Number(it?.ingredient_id)
        if (Number.isInteger(ingId) && ingId > 0) idSet.add(ingId)
      })
    }

    setIngredients([])
    setChecked(new Set())
    ingredientsRef.current = []
    checkedRef.current = new Set()

    const listId = activeShoppingListIdRef.current
    if (isAuthenticated && listId && idSet.size > 0) {
      setShoppingSyncStatus('syncing')
      try {
        await Promise.allSettled(Array.from(idSet).map(ingId => shoppingListsApi.removeItem(listId, ingId)))
        await reloadShoppingLists(listId)
      } catch {
        setShoppingSyncStatus('local')
      }
    }
  }, [activeShoppingList, isAuthenticated, reloadShoppingLists])

  const effectiveFridgeSyncStatus = isAuthenticated ? fridgeSyncStatus : 'local'
  const effectiveShoppingSyncStatus = isAuthenticated ? shoppingSyncStatus : 'local'

  const value = useMemo(
    () => ({
      fridgeItems,
      fridgeRecords,
      fridgeSyncStatus: effectiveFridgeSyncStatus,
      reloadFridge,
      toggleFridgeItem,
      addFridgeItem,
      updateFridgeItem,
      removeFridgeItem,
      shoppingLists,
      activeShoppingListId,
      activeShoppingList,
      shoppingSyncStatus: effectiveShoppingSyncStatus,
      autoAddPurchasedToFridge,
      setAutoAddPurchasedToFridge,
      reloadShoppingLists,
      selectShoppingList,
      createShoppingList,
      renameShoppingList,
      deleteShoppingList,
      ingredients,
      checked,
      checkIngredient,
      addIngredient,
      addBulkIngredients,
      updateIngredient,
      removeIngredient,
      clearChecked,
      clearAllIngredients,
    }),
    [
      fridgeItems,
      fridgeRecords,
      effectiveFridgeSyncStatus,
      reloadFridge,
      toggleFridgeItem,
      addFridgeItem,
      updateFridgeItem,
      removeFridgeItem,
      shoppingLists,
      activeShoppingListId,
      activeShoppingList,
      effectiveShoppingSyncStatus,
      autoAddPurchasedToFridge,
      reloadShoppingLists,
      selectShoppingList,
      createShoppingList,
      renameShoppingList,
      deleteShoppingList,
      ingredients,
      checked,
      checkIngredient,
      addIngredient,
      addBulkIngredients,
      updateIngredient,
      removeIngredient,
      clearChecked,
      clearAllIngredients,
    ]
  )

  return <ShoppingContext.Provider value={value}>{children}</ShoppingContext.Provider>
}

/**
 * Hook truy cập riêng phân hệ Đi chợ & Tủ lạnh (tránh re-render khi Thực đơn hoặc Gia đình đổi).
 */
// oxlint-disable-next-line react/only-export-components
export function useShopping() {
  return useContext(ShoppingContext)
}
