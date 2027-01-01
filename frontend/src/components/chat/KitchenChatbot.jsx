/**
 * @file components/chat/KitchenChatbot.jsx
 * @description Trợ lý Bếp DailyMeal nổi ở góc dưới bên phải màn hình, tích hợp Mascot Eco-AI Sprout Bot
 * tại 3 vị trí (Launcher, Header, Bong bóng tin nhắn Bot), kết nối dữ liệu thực đơn, tủ lạnh, gia đình & kho công thức thật.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Clock, Flame, Moon, RotateCcw, Send, Sprout, Square, Sun, UtensilsCrossed, X } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { chatApi, isValidChatSessionId } from '@/services'
import { recipesApi, sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { getDishAllergyMatches, getUniqueAllergies } from '@/utils/allergies'
import { getCalendarDateForWeekDay, getLocalDateStr, getWeekKey, getWeekKeyAndDayIndex } from '@/utils/date'
import { getSlotDishIds } from '@/utils/mealPlan'
import { getScopedStorageKey, getUserScopeId } from '@/utils/userStorage'
import ChatMarkdown from './ChatMarkdown'
import MascotAvatar from './MascotAvatar'

const CHAT_HISTORY_KEY = 'dm_kitchen_chat_history_v1'
const CHAT_SESSION_KEY = 'dm_kitchen_chat_session_id_v1'
const CHAT_POS_KEY = 'dm_kitchen_chat_pos_v2'
const CHAT_WIN_POS_KEY = 'dm_kitchen_chat_win_pos_v1'
const MASCOT_SIZE = 76
const SAFE_EDGE = 16

const QUICK_PROMPTS = [
  'Thực đơn hôm nay có gì?',
  'Món nấu nhanh ≤ 30 phút',
  'Gợi ý món từ tủ lạnh',
  'Món canh thanh mát',
  'Đi chợ hôm nay thiếu gì?',
  'Kiểm tra dị ứng gia đình',
]

function getUiZoom() {
  if (typeof document === 'undefined') return 1
  const raw =
    document.documentElement.style.getPropertyValue('--ui-zoom') ||
    document.documentElement.style.zoom ||
    '1'
  const parsed = parseFloat(raw)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
}

function getViewportSize() {
  if (typeof window === 'undefined') return { vw: 1280, vh: 800, zoom: 1 }
  const zoom = getUiZoom()
  return {
    vw: Math.round(window.innerWidth / zoom),
    vh: Math.round(window.innerHeight / zoom),
    zoom,
  }
}

function clampMascotPos(pos, vw, vh) {
  const maxX = Math.max(SAFE_EDGE, vw - MASCOT_SIZE - SAFE_EDGE)
  const maxY = Math.max(SAFE_EDGE, vh - MASCOT_SIZE - SAFE_EDGE)
  return {
    x: Math.round(Math.max(SAFE_EDGE, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(SAFE_EDGE, Math.min(maxY, pos.y))),
  }
}

/** Giữ tọa độ hộp thoại chat luôn nằm trọn trong khung nhìn hiện tại. */
function clampWindowPos(pos, winW, winH, vw, vh) {
  const maxX = Math.max(SAFE_EDGE, vw - winW - SAFE_EDGE)
  const maxY = Math.max(SAFE_EDGE, vh - winH - SAFE_EDGE)
  return {
    x: Math.round(Math.max(SAFE_EDGE, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(SAFE_EDGE, Math.min(maxY, pos.y))),
  }
}

function loadInitialWinPos() {
  try {
    const raw = localStorage.getItem(CHAT_WIN_POS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Number.isFinite(parsed?.x) && Number.isFinite(parsed?.y)) {
        return { x: Math.round(parsed.x), y: Math.round(parsed.y) }
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return null
}

function loadInitialPos() {
  const { vw, vh } = getViewportSize()
  const fallback = { x: vw - MASCOT_SIZE - 22, y: vh - MASCOT_SIZE - 22 }
  try {
    const raw = localStorage.getItem(CHAT_POS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Number.isFinite(parsed?.x) && Number.isFinite(parsed?.y)) {
        return clampMascotPos(parsed, vw, vh)
      }
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return clampMascotPos(fallback, vw, vh)
}

function getInitialWelcome() {
  return [
    {
      id: 'welcome-1',
      sender: 'bot',
      text: 'Chào bạn! Mình có thể giúp bạn xem **thực đơn Sáng · Trưa · Tối**, tìm món ngon theo nguyên liệu sẵn có, lọc dị ứng gia đình hoặc kiểm tra sổ đi chợ. Bạn muốn bắt đầu từ đâu nhé?',
      dishes: [],
      action: null,
    },
  ]
}

function loadSavedMessages(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(CHAT_HISTORY_KEY, scope))
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return getInitialWelcome()
}

function loadSavedSessionId(scope) {
  try {
    const raw = localStorage.getItem(getScopedStorageKey(CHAT_SESSION_KEY, scope))
    return isValidChatSessionId(raw) ? raw : ''
  } catch {
    return ''
  }
}

const MEAL_GROUP_META = [
  { key: 'breakfast', label: 'Bữa sáng' },
  { key: 'lunch', label: 'Bữa trưa' },
  { key: 'dinner', label: 'Bữa tối' },
]

const WEEKDAY_VN_NAMES = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']

/**
 * Xác định ngày lịch người dùng đang hỏi thực đơn (hôm nay, ngày mai, hôm qua hoặc Thứ 2..Chủ Nhật).
 *
 * @param {string} lowerQuery - Câu hỏi đã chuyển chữ thường.
 * @returns {{ label: string, dateKey: string, weekKey: string, dayIdx: number }}
 */
function resolveQueriedPlanDay(lowerQuery) {
  const now = new Date()
  const makeFromOffset = (deltaDays, prefixLabel) => {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + deltaDays)
    const dateKey = getLocalDateStr(dt)
    const mapped = getWeekKeyAndDayIndex(dateKey)
    const [, mm, dd] = dateKey.split('-')
    const wdName = mapped ? WEEKDAY_VN_NAMES[mapped.dayIdx] : ''
    return {
      label: `${prefixLabel} (${wdName}, ${dd}/${mm})`,
      dateKey,
      weekKey: mapped?.weekKey || getWeekKey(0),
      dayIdx: mapped?.dayIdx ?? 0,
    }
  }

  if (/(ngày mai|hôm mai|\bmai\b)/.test(lowerQuery)) {
    return makeFromOffset(1, 'ngày mai')
  }
  if (/(hôm qua)/.test(lowerQuery)) {
    return makeFromOffset(-1, 'hôm qua')
  }

  const weekdayPatterns = [
    { re: /(thứ\s*2|thứ\s*hai|\bt2\b)/, idx: 0 },
    { re: /(thứ\s*3|thứ\s*ba|\bt3\b)/, idx: 1 },
    { re: /(thứ\s*4|thứ\s*tư|\bt4\b)/, idx: 2 },
    { re: /(thứ\s*5|thứ\s*năm|\bt5\b)/, idx: 3 },
    { re: /(thứ\s*6|thứ\s*sáu|\bt6\b)/, idx: 4 },
    { re: /(thứ\s*7|thứ\s*bảy|\bt7\b)/, idx: 5 },
    { re: /(chủ\s*nhật|\bcn\b)/, idx: 6 },
  ]
  for (const pat of weekdayPatterns) {
    if (pat.re.test(lowerQuery)) {
      const wk = getWeekKey(0)
      const dateKey = getCalendarDateForWeekDay(wk, pat.idx) || getLocalDateStr(now)
      const [, mm, dd] = dateKey.split('-')
      return {
        label: `${WEEKDAY_VN_NAMES[pat.idx]} (${dd}/${mm})`,
        dateKey,
        weekKey: wk,
        dayIdx: pat.idx,
      }
    }
  }

  return makeFromOffset(0, 'hôm nay')
}

/** Kiểm tra câu hỏi có đang hỏi về thực đơn đã lên (hôm nay / ngày mai / thứ trong tuần) hay không. */
function isMealPlanQuestion(rawText) {
  const q = String(rawText || '').trim().toLowerCase()
  // Loại trừ các câu hỏi cụ thể về Đi chợ, Tủ lạnh hoặc Dị ứng dù có chứa "hôm nay"
  if (/(đi chợ|mua gì|nguyên liệu thiếu|tủ lạnh|dị ứng|kiêng)/.test(q)) return false
  return /(hôm nay|ngày mai|hôm qua|ăn gì|thực đơn|bữa cơm|bữa sáng|bữa trưa|bữa tối|thứ\s*[2-7]|chủ\s*nhật)/.test(q)
}

export default function KitchenChatbot({ onShowRecipe, onNavigate }) {
  const { user, isAuthenticated } = useAuth()
  const userScope = getUserScopeId(user)
  const {
    catalogDishes,
    dishCache,
    registerDishInCache,
    weekPlan,
    currentWeekKey,
    getPlanForWeek,
    getDayServings,
    fridgeItems,
    ingredients,
    checked,
    members,
    mealProfile,
  } = useApp()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState(() => loadSavedMessages(userScope))
  const [chatSessionId, setChatSessionId] = useState(() => loadSavedSessionId(userScope))
  const [aiOnline, setAiOnline] = useState(false)
  const [draft, setDraft] = useState('')
  const [thinking, setThinking] = useState(false)
  const [sessionSeed] = useState(() => Math.floor(Math.random() * 1e6))
  const [viewport, setViewport] = useState(getViewportSize)
  const [pos, setPos] = useState(loadInitialPos)
  const [winPos, setWinPos] = useState(loadInitialWinPos)
  const [isDragging, setIsDragging] = useState(false)
  const [isDraggingWindow, setIsDraggingWindow] = useState(false)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [hasExternalModalOpen, setHasExternalModalOpen] = useState(false)

  const listEndRef = useRef(null)
  const inputRef = useRef(null)
  const promptsRef = useRef(null)
  const msgSeqRef = useRef(1)

  // Theo dõi các hộp thoại modal khác trong DOM để tự ẩn bong bóng mascot, tránh đè lên nút "+ Thêm" / "Lưu"
  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const checkModalPresence = () => {
      const dialogs = document.querySelectorAll(
        '[role="dialog"][aria-modal="true"], .dm-modal-backdrop, .cs-modal-backdrop, .rqv-backdrop, .auth-overlay'
      )
      let foundExternal = false
      dialogs.forEach(el => {
        if (!el.closest('.dmc-root')) foundExternal = true
      })
      setHasExternalModalOpen(foundExternal)
    }

    checkModalPresence()
    const observer = new MutationObserver(checkModalPresence)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])
  const abortStreamRef = useRef(null)
  const sessionLoadedRef = useRef(false)
  const dragRef = useRef({ active: false, pointerId: null, startX: 0, startY: 0, origX: 0, origY: 0 })
  const winDragRef = useRef({ active: false, pointerId: null, startX: 0, startY: 0, origX: 0, origY: 0, moved: false })
  const hasDraggedRef = useRef(false)

  const familyProfileIds = useMemo(
    () =>
      (members || [])
        .map(m => Number(m?.profileId ?? m?.profile_id))
        .filter(id => Number.isInteger(id) && id > 0),
    [members]
  )

  useEffect(() => {
    try {
      const key = getScopedStorageKey(CHAT_SESSION_KEY, userScope)
      if (chatSessionId) localStorage.setItem(key, chatSessionId)
      else localStorage.removeItem(key)
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [chatSessionId, userScope])

  // Tải lại lịch sử phiên hội thoại từ Redis (`GET /api/v1/chat/sessions/{session_id}`) khi đã đăng nhập
  useEffect(() => {
    if (!isAuthenticated || !chatSessionId || sessionLoadedRef.current) return undefined
    let active = true
    sessionLoadedRef.current = true
    chatApi
      .getSessionHistory(chatSessionId)
      .then(data => {
        if (!active) return
        const serverMsgs = Array.isArray(data?.messages) ? data.messages : []
        if (serverMsgs.length > 0) {
          const mapped = serverMsgs.map((m, idx) => ({
            id: `srv-${chatSessionId}-${idx}`,
            sender: m.role === 'user' ? 'user' : 'bot',
            text: String(m.content || ''),
            dishes: [],
            action: null,
          }))
          setMessages([...getInitialWelcome(), ...mapped])
          setAiOnline(true)
        }
      })
      .catch(() => {
        // Phiên cũ trên Redis hết hạn hoặc chưa tạo — giữ lịch sử hiện có
      })
    return () => {
      active = false
    }
  }, [isAuthenticated, chatSessionId])

  useEffect(() => {
    return () => {
      abortStreamRef.current?.abort()
    }
  }, [])

  const syncPromptScroll = useCallback(() => {
    const el = promptsRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    const el = promptsRef.current
    if (!el) return undefined

    const rafId = requestAnimationFrame(syncPromptScroll)
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncPromptScroll) : null
    ro?.observe(el)

    function handleWheel(e) {
      if (el.scrollWidth <= el.clientWidth) return
      if (e.deltaY !== 0) {
        e.preventDefault()
        el.scrollLeft += e.deltaY
      }
    }
    el.addEventListener('wheel', handleWheel, { passive: false })

    return () => {
      cancelAnimationFrame(rafId)
      ro?.disconnect()
      el.removeEventListener('wheel', handleWheel)
    }
  }, [open, syncPromptScroll])

  useEffect(() => {
    function handleResize() {
      const nextVp = getViewportSize()
      setViewport(nextVp)
      setPos(prev => clampMascotPos(prev, nextVp.vw, nextVp.vh))
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const safeCatalog = useMemo(
    () => catalogDishes.filter(d => getDishAllergyMatches(d, members).length === 0),
    [catalogDishes, members]
  )

  useEffect(() => {
    try {
      const compact = messages.slice(-24)
      localStorage.setItem(getScopedStorageKey(CHAT_HISTORY_KEY, userScope), JSON.stringify(compact))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [messages, userScope])

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      setTimeout(() => inputRef.current?.focus(), 80)
    }
  }, [open, messages.length, thinking])

  /** Xóa phiên chat trên Redis (`DELETE /api/v1/chat/sessions/{session_id}`) và khởi tạo lại cuộc trò chuyện mới. */
  function handleResetChat() {
    abortStreamRef.current?.abort()
    const oldSession = chatSessionId
    setChatSessionId('')
    sessionLoadedRef.current = false
    setMessages(getInitialWelcome())
    setThinking(false)
    if (isAuthenticated && oldSession) {
      chatApi.deleteSession(oldSession).catch(() => {})
    }
  }

  /** Quét nhanh nội dung phản hồi AI để gắn tối đa 3 thẻ món có thật trong kho công thức giúp người dùng bấm mở ngay. */
  function extractMentionedDishes(replyText) {
    const lowerReply = String(replyText || '').toLowerCase()
    if (!lowerReply || catalogDishes.length === 0) return []
    const matched = []
    for (const d of catalogDishes) {
      if (matched.length >= 3) break
      const clean = stripDishEmoji(d.name).toLowerCase()
      if (clean.length >= 4 && lowerReply.includes(clean)) {
        matched.push(formatDishCard(d))
      }
    }
    return matched
  }

  function formatDishCard(d) {
    const rawKcal = Number(d.kcal) || parseInt(String(d.cal || ''), 10) || 0
    return {
      id: d.id,
      name: stripDishEmoji(d.name),
      time: Number(d.time) > 0 ? Math.round(Number(d.time)) : 20,
      kcal: rawKcal > 0 ? Math.round(rawKcal) : 0,
      category: d.category || 'Món gia đình',
    }
  }

  /**
   * Tuyển chọn các món ăn ngon mắt – ngon miệng – cân bằng mâm cơm Việt (1 Món mặn + 1 Món canh + 1 Món rau/xào),
   * ưu tiên món có ảnh thật sắc nét, không trùng nhóm tên (tránh gợi ý lặp 2 món cánh gà giống nhau).
   *
   * @param {Array} pool - Danh sách món ăn đã lọc an toàn dị ứng.
   * @param {number} [count=3] - Số món cần chọn.
   * @returns {Array}
   */
  function pickAppetizingDishes(pool, count = 3) {
    const list = Array.isArray(pool) ? pool.filter(d => d?.id && d?.name) : []
    if (list.length === 0) return []

    const familyKey = d =>
      stripDishEmoji(d.name)
        .toLowerCase()
        .split(/\s+/)
        .slice(0, 2)
        .join(' ')

    const hasRealPhoto = d => {
      const url = String(d?.img || d?.image_url || '').trim()
      return Boolean(url) && !url.includes('dish-fallback')
    }

    // Xoay nhẹ danh sách theo lượt hỏi để gợi ý luôn tươi mới, không lặp cứng 1 bộ món duy nhất
    const rotateSeed = (sessionSeed + msgSeqRef.current * 7) % Math.max(1, list.length)
    const rotated = [...list.slice(rotateSeed), ...list.slice(0, rotateSeed)]
    const ranked = [...rotated].sort((a, b) => Number(hasRealPhoto(b)) - Number(hasRealPhoto(a)))

    const isSoup = d =>
      d.type === 'canh' ||
      d.dishTypeCode === 'soup' ||
      d.dishTypeId === 2 ||
      /(^|\s)(canh|súp)(\s|$)/i.test(stripDishEmoji(d.name))
    const isSideVeg = d =>
      !isSoup(d) &&
      (d.type === 'rau' ||
        d.dishTypeCode === 'side' ||
        d.dishTypeId === 3 ||
        /(xào|luộc|gỏi|nộm|salad|rau)/i.test(stripDishEmoji(d.name)))
    const isMain = d =>
      !isSoup(d) &&
      !isSideVeg(d) &&
      (d.type === 'man' || d.dishTypeCode === 'main' || d.dishTypeId === 1)

    const picked = []
    const usedIds = new Set()
    const usedFamilies = new Set()

    const takeOne = predicate => {
      const found = ranked.find(
        d => !usedIds.has(d.id) && !usedFamilies.has(familyKey(d)) && predicate(d)
      )
      if (found) {
        picked.push(found)
        usedIds.add(found.id)
        usedFamilies.add(familyKey(found))
      }
    }

    // Cân bằng chuẩn mâm cơm Việt: Món mặn đậm đà · Món canh thanh mát · Món rau/xào hài hòa
    takeOne(isMain)
    if (picked.length < count) takeOne(isSoup)
    if (picked.length < count) takeOne(isSideVeg)

    // Bổ sung thêm nếu thiếu, vẫn giữ nguyên tắc khác nhóm tên món
    for (const d of ranked) {
      if (picked.length >= count) break
      if (usedIds.has(d.id) || usedFamilies.has(familyKey(d))) continue
      picked.push(d)
      usedIds.add(d.id)
      usedFamilies.add(familyKey(d))
    }

    return picked.slice(0, count).map(formatDishCard)
  }

  /**
   * Xây dựng cấu trúc nhóm 3 bữa (Bữa sáng · Bữa trưa · Bữa tối) cho ngày được hỏi từ thực đơn đang lưu.
   *
   * @param {string} rawText - Câu hỏi của người dùng.
   * @returns {{ target: object, mealGroups: Array, totalDishes: number, nonEmptyMealCount: number, servings: number }}
   */
  function buildMealPlanBreakdown(rawText) {
    const q = String(rawText || '').trim().toLowerCase()
    const target = resolveQueriedPlanDay(q)
    const findDishById = id => dishCache[id] || catalogDishes.find(d => d.id === id) || null
    const targetWeek = target.weekKey === currentWeekKey ? weekPlan : getPlanForWeek(target.weekKey)
    const dayPlan = Array.isArray(targetWeek) ? targetWeek[target.dayIdx] : null

    const mealGroups = MEAL_GROUP_META.map(meta => {
      const ids = dayPlan ? getSlotDishIds(dayPlan[meta.key]) : []
      const dishes = ids
        .map(id => findDishById(id))
        .filter(Boolean)
        .map(formatDishCard)
      return {
        key: meta.key,
        label: meta.label,
        dishes,
      }
    })

    const totalDishes = mealGroups.reduce((sum, g) => sum + g.dishes.length, 0)
    const nonEmptyMealCount = mealGroups.filter(g => g.dishes.length > 0).length
    const servings = getDayServings ? getDayServings(target.dateKey) : 1

    return { target, mealGroups, totalDishes, nonEmptyMealCount, servings }
  }

  async function buildAssistantReply(rawText) {
    const trimmed = String(rawText || '').trim()
    const q = trimmed.toLowerCase()
    const activePool = safeCatalog.length > 0 ? safeCatalog : catalogDishes

    // 0a. Chào hỏi / hỏi khả năng của trợ lý
    if (/^(xin\s*chào|chào(\s+bạn|\s+bot|\s+dailymeal)?|hello|hi|hey|alo|bạn là ai|bạn làm được gì)[\s!?.,]*$/i.test(q)) {
      return {
        text: [
          'Chào bạn! Mình là **Trợ lý Bếp DailyMeal**, luôn sẵn sàng đồng hành cùng bữa cơm gia đình mình:',
          '- Xem nhanh **thực đơn Sáng · Trưa · Tối** theo ngày & số người ăn.',
          '- Tìm công thức theo **tên món**, **nguyên liệu tủ lạnh** hoặc **thời gian nấu ≤ 30 phút**.',
          '- Lọc món **an toàn dị ứng** và kiểm tra **sổ đi chợ**.',
          '',
          'Gửi tặng bạn 3 gợi ý ngon miệng cân bằng mâm cơm hôm nay:',
        ].join('\n'),
        dishes: pickAppetizingDishes(activePool, 3),
        followUps: ['Thực đơn hôm nay có gì?', 'Món nấu nhanh ≤ 30 phút', 'Gợi ý món từ tủ lạnh'],
        action: null,
      }
    }

    // 0b. Lời cảm ơn / phản hồi ngắn tích cực
    if (/^(cảm\s*ơn|cám\s*ơn|thanks|thank\s*you|ok|oke|okie|tốt\s*quá|tuyệt\s*vời|hay\s*quá|tạm\s*biệt|bye)[\s!?.,]*$/i.test(q)) {
      return {
        text: 'Rất vui được hỗ trợ căn bếp của nhà mình! Khi nào cần lên thực đơn, đổi món hay tìm công thức mới, cứ nhắn mình bất cứ lúc nào nhé.',
        dishes: [],
        action: null,
      }
    }

    // 0c. Giới hạn an toàn y khoa (đồng nhất với System Prompt của Backend)
    if (/(tiểu đường|cao huyết áp|huyết áp|bệnh gout|bệnh gút|đau dạ dày|ung thư|suy thận|viêm gan|mỡ máu|chữa bệnh|trị bệnh|uống thuốc|điều trị)/.test(q)) {
      return {
        text: [
          'Mình xin phép không tư vấn chế độ ăn theo bệnh lý hoặc mục đích điều trị y khoa để đảm bảo an toàn cho bạn.',
          'Với các vấn đề sức khỏe chuyên biệt, bạn nên trao đổi trực tiếp với **bác sĩ hoặc chuyên gia dinh dưỡng** nhé.',
          '',
          'Nếu bạn cần gợi ý bữa cơm gia đình hằng ngày (món ít dầu mỡ, thanh đạm hoặc tránh nguyên liệu dị ứng đã khai báo), mình luôn sẵn sàng hỗ trợ!',
        ].join('\n'),
        dishes: [],
        followUps: ['Món canh thanh mát', 'Món nấu nhanh ≤ 30 phút'],
        action: null,
      }
    }

    // 1. Hỏi thực đơn (hôm nay / ngày mai / thứ trong tuần) -> trình bày tách bạch 3 bữa Sáng · Trưa · Tối
    if (isMealPlanQuestion(q)) {
      const { target, mealGroups, totalDishes, nonEmptyMealCount, servings } = buildMealPlanBreakdown(q)

      if (totalDishes > 0) {
        return {
          text: `Thực đơn ${target.label} (**${servings} người ăn**) hiện có **${nonEmptyMealCount} bữa** gồm **${totalDishes} món**. Bấm vào từng món để xem công thức và vào bếp ngay:`,
          dishes: [],
          mealGroups,
          planDateKey: target.dateKey,
          action: { page: 'plan', label: 'Mở Lên thực đơn' },
        }
      }

      return {
        text: `Thực đơn ${target.label} hiện chưa có món nào (**Bữa sáng**, **Bữa trưa** và **Bữa tối** đều đang trống). Mình chọn sẵn 3 món ngon mắt, hài hòa mặn – canh – rau để nhà mình tham khảo:`,
        dishes: pickAppetizingDishes(activePool, 3),
        followUps: ['Món nấu nhanh ≤ 30 phút', 'Gợi ý món từ tủ lạnh'],
        action: { page: 'plan', label: 'Lên thực đơn ngay' },
      }
    }

    // 2. Món nấu nhanh <= 30 phút
    if (/(nhanh|30 phút|30p|15 phút|15p|ít thời gian)/.test(q)) {
      const quickPool = activePool.filter(d => Number(d.time) > 0 && Number(d.time) <= 30)
      const quickList = pickAppetizingDishes(quickPool, 3)
      if (quickList.length > 0) {
        return {
          text: `Đây là **${quickList.length} món nấu nhanh ≤ 30 phút**, dễ làm, tròn vị và an toàn cho cả nhà:`,
          dishes: quickList,
          action: { page: 'recipes', label: 'Xem thêm ở Khám phá' },
        }
      }
    }

    // 2b. Món canh thanh mát dễ nấu
    if (/(món canh|thanh mát|canh dễ nấu)/.test(q)) {
      const soupPool = activePool.filter(
        d => d.type === 'canh' || d.dishTypeName === 'soup' || /(canh|súp)/.test(stripDishEmoji(d.name).toLowerCase())
      )
      const soupList = pickAppetizingDishes(soupPool, 3)
      if (soupList.length > 0) {
        return {
          text: `Mình gợi ý **${soupList.length} món canh thanh mát**, dễ nấu để bữa cơm thêm hài hòa:`,
          dishes: soupList,
          action: { page: 'recipes', query: 'canh', label: 'Xem thêm món canh' },
        }
      }
    }

    // 3. Tủ lạnh / nguyên liệu sẵn có
    if (/(tủ lạnh|có sẵn|còn gì)/.test(q)) {
      if (fridgeItems.length === 0) {
        return {
          text: 'Tủ lạnh hiện chưa ghi nhận nguyên liệu nào có sẵn. Bạn hãy thêm nguyên liệu đang có tại **Đi chợ → Tủ lạnh** để mình gợi ý đúng món nấu được ngay nhé! Trong lúc chờ, mời bạn tham khảo 3 món dễ nấu:',
          dishes: pickAppetizingDishes(activePool, 3),
          action: { page: 'shopping', label: 'Mở Đi chợ & Tủ lạnh' },
        }
      }
      const matched = activePool.filter(d => {
        const text = (d.ingredients || [])
          .map(i => (typeof i === 'string' ? i : i?.ingredient_name || i?.name || ''))
          .join(' ')
          .toLowerCase()
        return fridgeItems.some(f => text.includes(f.toLowerCase()))
      })

      if (matched.length > 0) {
        return {
          text: `Từ các nguyên liệu sẵn có trong tủ lạnh (**${fridgeItems.slice(0, 4).join(', ')}**), nhà mình có thể vào bếp nấu ngay:`,
          dishes: pickAppetizingDishes(matched, 3),
          action: null,
        }
      }
      return {
        text: `Tủ lạnh đang có **${fridgeItems.slice(0, 5).join(', ')}**, nhưng trong danh sách gợi ý nhanh chưa có món khớp trực tiếp. Bạn có thể tham khảo 3 món dễ kết hợp bên dưới hoặc lọc thêm trong kho công thức:`,
        dishes: pickAppetizingDishes(activePool, 3),
        action: { page: 'recipes', label: 'Tìm trong kho công thức' },
      }
    }

    // 4. Dị ứng & Gia đình
    if (/(dị ứng|kiêng|gia đình|khẩu vị)/.test(q)) {
      const allergies = getUniqueAllergies(members)
      const excluded = Array.isArray(mealProfile?.excluded) ? mealProfile.excluded : []
      if (allergies.length === 0 && excluded.length === 0) {
        return {
          text: `Hồ sơ gia đình hiện có **${members.length} thành viên** và chưa ghi nhận dị ứng nào. Bạn có thể bổ sung thêm nguyên liệu kiêng cho từng người tại trang **Gia đình** để hệ thống lọc tự động.`,
          dishes: [],
          action: { page: 'family', label: 'Mở trang Gia đình' },
        }
      }
      return {
        text: `Hệ thống đang tự động lọc an toàn cho **${members.length} thành viên**: tránh tuyệt đối **${allergies.length > 0 ? allergies.join(', ') : 'chưa có dị ứng'}**${excluded.length > 0 ? ` và hạn chế **${excluded.join(', ')}**` : ''}. Dưới đây là 3 món ngon an toàn cho cả nhà:`,
        dishes: pickAppetizingDishes(safeCatalog.length > 0 ? safeCatalog : activePool, 3),
        action: { page: 'family', label: 'Chỉnh hồ sơ gia đình' },
      }
    }

    // 5. Đi chợ
    if (/(đi chợ|mua gì|nguyên liệu thiếu)/.test(q)) {
      const remaining = Math.max(0, ingredients.length - checked.size)
      return {
        text:
          ingredients.length === 0
            ? 'Giỏ đi chợ hiện đang trống. Bạn có thể mở trang Đi chợ để thêm nguyên liệu cần mua.'
            : remaining === 0
              ? `Tuyệt vời! Bạn đã chọn mua đủ ${ingredients.length}/${ingredients.length} nguyên liệu trong sổ đi chợ.`
              : `Sổ đi chợ hiện còn ${remaining}/${ingredients.length} nguyên liệu chưa mua. Bấm vào dưới đây để xem chi tiết từng quầy nhé.`,
        dishes: [],
        action: { page: 'shopping', label: 'Mở sổ Đi chợ' },
      }
    }

    // 6. Tìm trực tiếp trong kho công thức địa phương + Backend PostgreSQL (`/api/v1/recipes`)
    const cleanKeyword = rawText
      .replace(/^(tìm|gợi ý|món|công thức|nấu|cách làm)\s+/i, '')
      .trim()
    const kw = (cleanKeyword || rawText).trim().toLowerCase()

    const localMatches = activePool.filter(d => {
      const ingText = (d.ingredients || [])
        .map(i => (typeof i === 'string' ? i : i?.ingredient_name || i?.name || ''))
        .join(' ')
      const haystack = `${stripDishEmoji(d.name)} ${d.category || ''} ${ingText}`.toLowerCase()
      return haystack.includes(kw)
    })

    if (localMatches.length > 0) {
      return {
        text: `Mình tìm thấy ${localMatches.length} công thức phù hợp với "${rawText.trim()}" (đã lọc an toàn cho gia đình):`,
        dishes: localMatches.slice(0, 3).map(formatDishCard),
        action: { page: 'recipes', query: cleanKeyword || rawText.trim(), label: 'Xem thêm kết quả' },
      }
    }

    try {
      const res = await recipesApi.list({ q: cleanKeyword || rawText.trim(), page: 1, limit: 4 })
      if (Array.isArray(res?.items) && res.items.length > 0) {
        registerDishInCache(res.items)
        const safeApiItems = res.items.filter(d => getDishAllergyMatches(d, members).length === 0)
        const showList = (safeApiItems.length > 0 ? safeApiItems : res.items).slice(0, 3)
        return {
          text: `Mình vừa tra cứu từ kho công thức cho từ khóa "${cleanKeyword || rawText.trim()}":`,
          dishes: showList.map(formatDishCard),
          action: { page: 'recipes', query: cleanKeyword || rawText.trim(), label: 'Mở trang Khám phá' },
        }
      }
    } catch {
      // Nếu mất kết nối API, chuyển sang gợi ý nhẹ nhàng bên dưới
    }

    // Phản hồi khoa học, chỉn chu, thân thiện khi chưa tìm thấy món khớp từ khóa + gợi ý mâm 3 món cân bằng ngon mắt
    const appetizingPicks = pickAppetizingDishes(activePool, 3)
    const allergyNote =
      members.length > 0
        ? ' (đã lọc an toàn theo hồ sơ gia đình)'
        : ''

    return {
      text: [
        `Mình chưa tìm thấy món ăn nào khớp với **"${trimmed}"** trong kho công thức DailyMeal.`,
        '',
        'Để mình tìm chuẩn xác hơn, bạn có thể thử:',
        '- Nhập **tên món hoặc nguyên liệu chính** *(VD: "thịt kho", "cá hồi", "canh chua", "đậu phụ")*.',
        '- Hỏi nhanh **thực đơn Sáng · Trưa · Tối**, **món nấu nhanh ≤ 30 phút** hoặc **món từ tủ lạnh**.',
        '',
        `Thay vào đó, mời nhà mình tham khảo **3 món ngon miệng, cân bằng Mặn · Canh · Rau** dưới đây${allergyNote}:`,
      ].join('\n'),
      dishes: appetizingPicks,
      followUps: ['Thực đơn hôm nay có gì?', 'Món nấu nhanh ≤ 30 phút', 'Món canh thanh mát'],
      action: { page: 'recipes', label: 'Khám phá toàn bộ kho món ăn' },
    }
  }

  async function submitPrompt(rawText) {
    const clean = String(rawText || '').trim()
    if (!clean || thinking) return

    const userSeq = msgSeqRef.current++
    const userMsg = {
      id: `u-${sessionSeed}-${userSeq}`,
      sender: 'user',
      text: clean,
    }
    setMessages(prev => [...prev, userMsg])
    setDraft('')
    setThinking(true)

    try {
      // Ưu tiên gọi API Chatbot AI thực tế (SSE stream `/api/v1/chat/messages/stream` -> fallback `/api/v1/chat/messages`) khi đã đăng nhập
      if (isAuthenticated) {
        const botSeq = msgSeqRef.current++
        const botId = `b-${sessionSeed}-${botSeq}`
        setMessages(prev => [
          ...prev,
          { id: botId, sender: 'bot', text: '', dishes: [], action: null, streaming: true },
        ])

        const controller = new AbortController()
        abortStreamRef.current = controller
        let gotAnyStreamDelta = false

        try {
          const result = await chatApi.streamMessage({
            message: clean,
            session_id: chatSessionId || undefined,
            profile_ids: familyProfileIds,
            signal: controller.signal,
            onMeta: meta => {
              if (meta?.session_id) setChatSessionId(meta.session_id)
            },
            onDelta: (_chunk, accumulated) => {
              gotAnyStreamDelta = true
              setAiOnline(true)
              setMessages(prev =>
                prev.map(m => (m.id === botId ? { ...m, text: accumulated } : m))
              )
            },
          })

          if (result?.session_id) setChatSessionId(result.session_id)
          const finalReply = result?.reply || ''
          if (finalReply) {
            setAiOnline(true)
            const planInfo = isMealPlanQuestion(clean) ? buildMealPlanBreakdown(clean) : null
            const attachMealGroups = planInfo && planInfo.totalDishes > 0 ? planInfo.mealGroups : null
            const mentionedDishes = attachMealGroups ? [] : extractMentionedDishes(finalReply)
            setMessages(prev =>
              prev.map(m =>
                m.id === botId
                  ? {
                      ...m,
                      text: finalReply,
                      dishes: mentionedDishes,
                      mealGroups: attachMealGroups,
                      planDateKey: attachMealGroups ? planInfo.target.dateKey : null,
                      action: attachMealGroups ? { page: 'plan', label: 'Mở Lên thực đơn' } : null,
                      streaming: false,
                    }
                  : m
              )
            )
            return
          }
        } catch (streamErr) {
          if (streamErr?.name === 'AbortError') return
          // Nếu chưa nhận được stream nào, thử gọi endpoint JSON đồng bộ `/api/v1/chat/messages`
          if (!gotAnyStreamDelta) {
            try {
              const syncRes = await chatApi.sendMessage({
                message: clean,
                session_id: chatSessionId || undefined,
                profile_ids: familyProfileIds,
              })
              if (syncRes?.session_id) setChatSessionId(syncRes.session_id)
              if (syncRes?.reply) {
                setAiOnline(true)
                const planInfo = isMealPlanQuestion(clean) ? buildMealPlanBreakdown(clean) : null
                const attachMealGroups = planInfo && planInfo.totalDishes > 0 ? planInfo.mealGroups : null
                const mentionedDishes = attachMealGroups ? [] : extractMentionedDishes(syncRes.reply)
                setMessages(prev =>
                  prev.map(m =>
                    m.id === botId
                      ? {
                          ...m,
                          text: syncRes.reply,
                          dishes: mentionedDishes,
                          mealGroups: attachMealGroups,
                          planDateKey: attachMealGroups ? planInfo.target.dateKey : null,
                          action: attachMealGroups ? { page: 'plan', label: 'Mở Lên thực đơn' } : null,
                          streaming: false,
                        }
                      : m
                  )
                )
                return
              }
            } catch {
              // Dịch vụ LLM/Redis chưa cấu hình key hoặc tạm gián đoạn -> dùng trợ lý tra cứu CSDL dự phòng
            }
          }
        }

        // Fallback mềm sang trợ lý tra cứu công thức cục bộ + PostgreSQL nếu AI backend chưa sẵn sàng
        const fallbackReply = await buildAssistantReply(clean)
        setMessages(prev =>
          prev.map(m =>
            m.id === botId
              ? {
                  ...m,
                  text: fallbackReply.text,
                  dishes: fallbackReply.dishes || [],
                  mealGroups: fallbackReply.mealGroups || null,
                  planDateKey: fallbackReply.planDateKey || null,
                  followUps: fallbackReply.followUps || null,
                  action: fallbackReply.action || null,
                  streaming: false,
                }
              : m
          )
        )
        return
      }

      // Chế độ khách chưa đăng nhập: dùng trợ lý tra cứu công thức trực tiếp
      const reply = await buildAssistantReply(clean)
      const botSeq = msgSeqRef.current++
      setMessages(prev => [
        ...prev,
        {
          id: `b-${sessionSeed}-${botSeq}`,
          sender: 'bot',
          text: reply.text,
          dishes: reply.dishes || [],
          mealGroups: reply.mealGroups || null,
          planDateKey: reply.planDateKey || null,
          followUps: reply.followUps || null,
          action: reply.action || null,
        },
      ])
    } finally {
      abortStreamRef.current = null
      setThinking(false)
    }
  }

  /** Dừng phản hồi đang tạo nếu người dùng muốn đổi câu hỏi ngay. */
  function handleStopThinking() {
    abortStreamRef.current?.abort()
    setMessages(prev =>
      prev
        .map(m => (m.streaming ? { ...m, streaming: false } : m))
        .filter(m => m.sender === 'user' || m.text || (m.dishes && m.dishes.length > 0) || (m.mealGroups && m.mealGroups.length > 0))
    )
    setThinking(false)
  }

  function handleFormSubmit(e) {
    e.preventDefault()
    submitPrompt(draft)
  }

  function handlePointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    }
    hasDraggedRef.current = false
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  function handlePointerMove(e) {
    if (!dragRef.current.active) return
    const zoom = getUiZoom()
    const dx = (e.clientX - dragRef.current.startX) / zoom
    const dy = (e.clientY - dragRef.current.startY) / zoom
    if (!hasDraggedRef.current && Math.hypot(dx, dy) >= 5) {
      hasDraggedRef.current = true
      setIsDragging(true)
    }
    if (hasDraggedRef.current) {
      setPos(clampMascotPos({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy }, viewport.vw, viewport.vh))
    }
  }

  function handlePointerUp(e) {
    if (!dragRef.current.active) return
    dragRef.current.active = false
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    } catch {
      // Bỏ qua nếu pointer chưa được capture
    }
    setIsDragging(false)
    if (hasDraggedRef.current) {
      const zoom = getUiZoom()
      const dx = (e.clientX - dragRef.current.startX) / zoom
      const dy = (e.clientY - dragRef.current.startY) / zoom
      const finalPos = clampMascotPos(
        { x: dragRef.current.origX + dx, y: dragRef.current.origY + dy },
        viewport.vw,
        viewport.vh
      )
      setPos(finalPos)
      setWinPos(null)
      try {
        localStorage.setItem(CHAT_POS_KEY, JSON.stringify(finalPos))
        localStorage.removeItem(CHAT_WIN_POS_KEY)
      } catch {
        // Bỏ qua lỗi bộ nhớ
      }
    }
  }

  function handleLauncherClick() {
    if (hasDraggedRef.current) {
      hasDraggedRef.current = false
      return
    }
    setOpen(prev => !prev)
  }

  // Tính vị trí bung khung cửa sổ chat theo tọa độ mascot (hoặc tọa độ tự do người dùng vừa kéo)
  const isMobileViewport = viewport.vw <= 640
  const activeMascotSize = isMobileViewport ? 56 : MASCOT_SIZE
  const mascotCenterX = pos.x + activeMascotSize / 2
  const openOnRight = mascotCenterX <= viewport.vw / 2

  const winW = Math.min(390, Math.max(280, viewport.vw - 32))
  const winH = Math.min(540, Math.max(320, viewport.vh - 32))
  const openAbove = pos.y >= winH + 26 || pos.y > viewport.vh * 0.45
  const rawWinLeft = openOnRight ? pos.x : pos.x + activeMascotSize - winW
  const defaultWinLeft = Math.round(Math.max(SAFE_EDGE, Math.min(viewport.vw - winW - SAFE_EDGE, rawWinLeft)))
  const rawWinTop = openAbove ? pos.y - winH - 10 : pos.y + activeMascotSize + 10
  const defaultWinTop = Math.round(Math.max(SAFE_EDGE, Math.min(viewport.vh - winH - SAFE_EDGE, rawWinTop)))

  const resolvedWinPos = winPos
    ? clampWindowPos(winPos, winW, winH, viewport.vw, viewport.vh)
    : { x: defaultWinLeft, y: defaultWinTop }
  const winLeft = resolvedWinPos.x
  const winTop = resolvedWinPos.y

  /** Bắt đầu kéo di chuyển toàn bộ hộp thoại chat bằng thanh tiêu đề (bỏ qua khi bấm vào các nút hành động). */
  function handleWinPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (e.target.closest('button')) return
    winDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: winLeft,
      origY: winTop,
      moved: false,
    }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  /** Cập nhật vị trí hộp thoại chat mượt theo con trỏ chuột/chạm và tự chặn mép màn hình. */
  function handleWinPointerMove(e) {
    if (!winDragRef.current.active) return
    const zoom = getUiZoom()
    const dx = (e.clientX - winDragRef.current.startX) / zoom
    const dy = (e.clientY - winDragRef.current.startY) / zoom
    if (!winDragRef.current.moved && Math.hypot(dx, dy) >= 4) {
      winDragRef.current.moved = true
      setIsDraggingWindow(true)
    }
    if (winDragRef.current.moved) {
      const next = clampWindowPos(
        { x: winDragRef.current.origX + dx, y: winDragRef.current.origY + dy },
        winW,
        winH,
        viewport.vw,
        viewport.vh
      )
      setWinPos(next)
    }
  }

  /** Kết thúc kéo hộp thoại chat và lưu lại tọa độ mới vào `localStorage`. */
  function handleWinPointerUp(e) {
    if (!winDragRef.current.active) return
    winDragRef.current.active = false
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId)
    } catch {
      // Bỏ qua nếu pointer chưa được capture
    }
    setIsDraggingWindow(false)
    if (winDragRef.current.moved) {
      const zoom = getUiZoom()
      const dx = (e.clientX - winDragRef.current.startX) / zoom
      const dy = (e.clientY - winDragRef.current.startY) / zoom
      const finalWinPos = clampWindowPos(
        { x: winDragRef.current.origX + dx, y: winDragRef.current.origY + dy },
        winW,
        winH,
        viewport.vw,
        viewport.vh
      )
      setWinPos(finalWinPos)
      try {
        localStorage.setItem(CHAT_WIN_POS_KEY, JSON.stringify(finalWinPos))
      } catch {
        // Bỏ qua lỗi bộ nhớ
      }
    }
  }

  /** Nhấp đúp thanh tiêu đề để đưa hộp thoại chat về lại vị trí mặc định cạnh linh vật. */
  function handleWinHeaderDoubleClick(e) {
    if (e.target.closest('button')) return
    setWinPos(null)
    try {
      localStorage.removeItem(CHAT_WIN_POS_KEY)
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }

  const windowStyle = {
    width: `${winW}px`,
    height: `${winH}px`,
    left: `${winLeft}px`,
    top: `${winTop}px`,
    transformOrigin: `${openAbove ? 'bottom' : 'top'} ${openOnRight ? 'left' : 'right'}`,
  }

  const hasUserMessages = messages.some(m => m.sender === 'user')
  const hasSendContent = Boolean(draft.trim())
  const hideFloatingForModal = hasExternalModalOpen && !open

  return (
    <div className={`dmc-root${hideFloatingForModal ? ' is-modal-hidden' : ''}`}>
      {/* Cửa sổ khung chat hỗ trợ kéo di chuyển tự do bằng thanh tiêu đề */}
      <section
        className={`dmc-window${open ? ' is-open' : ' is-closed'}${isDraggingWindow ? ' is-dragging' : ''}`}
        style={windowStyle}
        role="dialog"
        aria-hidden={!open}
        aria-label="Trợ lý Bếp DailyMeal"
      >

          {/* Vị trí 2: Header của khung cửa sổ Chat (kéo thả để di chuyển hộp thoại, nhấp đúp để đặt lại vị trí) */}
          <header
            className="dmc-header"
            title="Kéo giữ để di chuyển khung chat (nhấp đúp để về vị trí mặc định)"
            onPointerDown={handleWinPointerDown}
            onPointerMove={handleWinPointerMove}
            onPointerUp={handleWinPointerUp}
            onPointerCancel={handleWinPointerUp}
            onDoubleClick={handleWinHeaderDoubleClick}
          >
            <div className="dmc-header-brand">
              <div className="dmc-header-avatar">
                <MascotAvatar className="dmc-mascot-img" />
              </div>
              <div className="dmc-header-copy">
                <strong>Trợ lý Bếp DailyMeal</strong>
                <span className="dmc-header-status">
                  <i className="dmc-status-dot" aria-hidden="true" />
                  {aiOnline ? 'Đang kết nối AI · Đồng bộ gia đình' : 'Trợ lý ẩm thực gia đình'}
                </span>
              </div>
            </div>

            <div className="dmc-header-actions">
              <button
                type="button"
                className="dmc-icon-btn"
                title="Bắt đầu cuộc trò chuyện mới"
                aria-label="Làm mới trò chuyện"
                onClick={handleResetChat}
              >
                <RotateCcw size={15} strokeWidth={2} />
              </button>
              <button
                type="button"
                className="dmc-icon-btn"
                title="Thu gọn"
                aria-label="Đóng khung chat"
                onClick={() => setOpen(false)}
              >
                <X size={17} strokeWidth={2} />
              </button>
            </div>
          </header>

          {/* Vùng danh sách tin nhắn + nền họa tiết sổ tay bếp SVG chìm */}
          <div className="dmc-messages-stage">
            <div className="dmc-doodle-bg" aria-hidden="true" />
            <div className="dmc-messages">
              {!hasUserMessages && (
                <div className="dmc-welcome-hero">
                  <div className="dmc-welcome-halo">
                    <MascotAvatar className="dmc-mascot-img" />
                  </div>
                  <h3>Bếp DailyMeal xin chào!</h3>
                  <div className="dmc-welcome-divider" aria-hidden="true">
                    <span />
                    <Sprout size={14} strokeWidth={2} />
                    <span />
                  </div>
                  <p>
                    Hỏi mình thực đơn hôm nay, mẹo nấu ăn hoặc nguyên liệu sẵn có để cùng tìm món ngon cho cả nhà.
                  </p>
                </div>
              )}

              {messages.map(msg => {
                if (msg.sender === 'user') {
                  return (
                    <div key={msg.id} className="dmc-row is-user">
                      <div className="dmc-bubble is-user">
                        {msg.text && <span>{msg.text}</span>}
                      </div>
                    </div>
                  )
                }

                const isWaitingFirstToken = Boolean(msg.streaming && !msg.text)

                return (
                  <div key={msg.id} className="dmc-row is-bot">
                    {/* Vị trí 3: Avatar bên cạnh từng tin nhắn trả lời của Bot (34x34) */}
                    <div className={`dmc-msg-avatar${isWaitingFirstToken ? ' is-thinking' : ''}`}>
                      <MascotAvatar className="dmc-mascot-img" />
                    </div>

                    <div className="dmc-bot-col">
                      <div className={`dmc-bubble is-bot${isWaitingFirstToken ? ' dmc-typing' : ''}`}>
                        {isWaitingFirstToken ? (
                          <>
                            <span>Đang chuẩn bị gợi ý cho nhà mình</span>
                            <span className="dmc-typing-dots" aria-hidden="true">
                              <i />
                              <i />
                              <i />
                            </span>
                          </>
                        ) : (
                          <ChatMarkdown text={msg.text} />
                        )}

                        {/* Hiển thị thực đơn phân tách rõ ràng 3 bữa: Bữa sáng · Bữa trưa · Bữa tối */}
                        {Array.isArray(msg.mealGroups) && msg.mealGroups.length > 0 && (
                          <div className="dmc-meal-groups">
                            {msg.mealGroups.map(group => {
                              const MealIcon =
                                group.key === 'breakfast'
                                  ? Sun
                                  : group.key === 'dinner'
                                    ? Moon
                                    : UtensilsCrossed
                              return (
                                <div key={group.key} className={`dmc-meal-group is-${group.key}`}>
                                  <div className="dmc-meal-group-head">
                                    <span className="dmc-meal-group-title">
                                      <MealIcon size={13} strokeWidth={2.2} aria-hidden="true" />
                                      <strong>{group.label}</strong>
                                    </span>
                                    <span className="dmc-meal-group-count">
                                      {group.dishes.length > 0 ? `${group.dishes.length} món` : 'Chưa lên món'}
                                    </span>
                                  </div>

                                  {group.dishes.length > 0 ? (
                                    <div className="dmc-dish-links">
                                      {group.dishes.map(dish => {
                                        const resolvedDish =
                                          dishCache?.[dish.id] ||
                                          catalogDishes.find(c => c.id === dish.id) ||
                                          dish
                                        const thumbSrc = sanitizeFoodImageUrl(
                                          resolvedDish?.img || resolvedDish?.image_url || dish.img,
                                          dish.id
                                        )
                                        return (
                                          <button
                                            key={`${group.key}-${dish.id}`}
                                            type="button"
                                            className="dmc-dish-chip"
                                            onClick={() => {
                                              if (onShowRecipe) {
                                                onShowRecipe(
                                                  dish.id,
                                                  msg.planDateKey
                                                    ? { source: 'plan', dateKey: msg.planDateKey }
                                                    : undefined
                                                )
                                              }
                                              if (window.innerWidth <= 640) setOpen(false)
                                            }}
                                          >
                                            <img
                                              src={thumbSrc}
                                              alt={dish.name}
                                              className="dmc-dish-thumb"
                                              loading="lazy"
                                              onError={e => {
                                                e.currentTarget.onerror = null
                                                e.currentTarget.src = sanitizeFoodImageUrl('', dish.id)
                                              }}
                                            />
                                            <div className="dmc-dish-chip-copy">
                                              <strong>{dish.name}</strong>
                                              <span>
                                                <Clock size={11} strokeWidth={2} />
                                                {dish.time}p
                                                {dish.kcal > 0 && (
                                                  <>
                                                    {' · '}
                                                    <Flame size={11} strokeWidth={2} />
                                                    {dish.kcal} kcal
                                                  </>
                                                )}
                                                {' · '}
                                                {dish.category}
                                              </span>
                                            </div>
                                            <ArrowRight size={13} strokeWidth={2} className="dmc-dish-arrow" />
                                          </button>
                                        )
                                      })}
                                    </div>
                                  ) : (
                                    <p className="dmc-meal-group-empty">Chưa chọn món cho bữa này.</p>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}

                        {Array.isArray(msg.dishes) && msg.dishes.length > 0 && (
                          <div className="dmc-dish-links">
                            {msg.dishes.map(dish => {
                              const resolvedDish =
                                dishCache?.[dish.id] ||
                                catalogDishes.find(c => c.id === dish.id) ||
                                dish
                              const thumbSrc = sanitizeFoodImageUrl(
                                resolvedDish?.img || resolvedDish?.image_url || dish.img,
                                dish.id
                              )
                              return (
                                <button
                                  key={dish.id}
                                  type="button"
                                  className="dmc-dish-chip"
                                  onClick={() => {
                                    if (onShowRecipe) onShowRecipe(dish.id, { source: 'explore' })
                                    if (window.innerWidth <= 640) setOpen(false)
                                  }}
                                >
                                  <img
                                    src={thumbSrc}
                                    alt={dish.name}
                                    className="dmc-dish-thumb"
                                    loading="lazy"
                                    onError={e => {
                                      e.currentTarget.onerror = null
                                      e.currentTarget.src = sanitizeFoodImageUrl('', dish.id)
                                    }}
                                  />
                                  <div className="dmc-dish-chip-copy">
                                    <strong>{dish.name}</strong>
                                    <span>
                                      <Clock size={11} strokeWidth={2} />
                                      {dish.time}p
                                      {dish.kcal > 0 && (
                                        <>
                                          {' · '}
                                          <Flame size={11} strokeWidth={2} />
                                          {dish.kcal} kcal
                                        </>
                                      )}
                                      {' · '}
                                      {dish.category}
                                    </span>
                                  </div>
                                  <ArrowRight size={13} strokeWidth={2} className="dmc-dish-arrow" />
                                </button>
                              )
                            })}
                          </div>
                        )}

                        {/* Chip gợi ý bấm 1 chạm để hỏi tiếp ngay trong tin nhắn */}
                        {Array.isArray(msg.followUps) && msg.followUps.length > 0 && !msg.streaming && (
                          <div className="dmc-followups" role="group" aria-label="Gợi ý câu hỏi tiếp theo">
                            {msg.followUps.map(fp => (
                              <button
                                key={fp}
                                type="button"
                                className="dmc-followup-pill"
                                disabled={thinking}
                                onClick={() => submitPrompt(fp)}
                              >
                                {fp}
                              </button>
                            ))}
                          </div>
                        )}

                        {msg.action && onNavigate && (
                          <button
                            type="button"
                            className="dmc-action-link"
                            onClick={() => {
                              onNavigate(msg.action.page, msg.action.query || '')
                              if (window.innerWidth <= 640) setOpen(false)
                            }}
                          >
                            <span>{msg.action.label}</span>
                            <ArrowRight size={13} strokeWidth={2} />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}

              {thinking && !messages.some(m => m.streaming) && (
                <div className="dmc-row is-bot">
                  <div className="dmc-msg-avatar is-thinking">
                    <MascotAvatar className="dmc-mascot-img" />
                  </div>
                  <div className="dmc-bubble is-bot dmc-typing">
                    <span>Đang chuẩn bị gợi ý cho nhà mình</span>
                    <span className="dmc-typing-dots" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                </div>
              )}

              <div ref={listEndRef} />
            </div>
          </div>

          {/* Gợi ý nhanh trượt ngang + nút điều hướng Trái/Phải + Gradient fade mép */}
          <div className="dmc-prompts-wrap">
            {canScrollLeft && (
              <>
                <span className="dmc-prompts-fade is-left" aria-hidden="true" />
                <button
                  type="button"
                  className="dmc-prompts-arrow is-left"
                  aria-label="Cuộn gợi ý sang trái"
                  onClick={() => promptsRef.current?.scrollBy({ left: -180, behavior: 'smooth' })}
                >
                  <ChevronLeft size={14} strokeWidth={2.2} />
                </button>
              </>
            )}

            <div
              ref={promptsRef}
              className="dmc-prompts"
              role="region"
              aria-label="Câu hỏi gợi ý nhanh"
              onScroll={syncPromptScroll}
            >
              {QUICK_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  className="dmc-prompt-pill"
                  onClick={() => submitPrompt(prompt)}
                  disabled={thinking}
                >
                  {prompt}
                </button>
              ))}
            </div>

            {canScrollRight && (
              <>
                <span className="dmc-prompts-fade is-right" aria-hidden="true" />
                <button
                  type="button"
                  className="dmc-prompts-arrow is-right"
                  aria-label="Cuộn gợi ý sang phải"
                  onClick={() => promptsRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}
                >
                  <ChevronRight size={14} strokeWidth={2.2} />
                </button>
              </>
            )}
          </div>

          {/* Thanh nhập tin nhắn hỏi Trợ lý Bếp */}
          <form className="dmc-input-bar" onSubmit={handleFormSubmit}>
            <input
              ref={inputRef}
              type="text"
              value={draft}
              maxLength={500}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape' && !draft.trim()) setOpen(false)
              }}
              placeholder="Hỏi món ăn, nguyên liệu hoặc thực đơn hôm nay..."
              aria-label="Nhập câu hỏi cho Trợ lý Bếp DailyMeal"
            />
            {thinking ? (
              <button
                type="button"
                className="dmc-send-btn is-stop"
                onClick={handleStopThinking}
                title="Dừng trả lời"
                aria-label="Dừng trả lời"
              >
                <Square size={13} fill="currentColor" strokeWidth={2} />
              </button>
            ) : (
              <button
                type="submit"
                className={`dmc-send-btn${hasSendContent ? ' is-ready' : ''}`}
                disabled={!hasSendContent}
                aria-label="Gửi tin nhắn"
              >
                <Send size={16} strokeWidth={2.1} />
              </button>
            )}
          </form>
        </section>

      {/* Mascot nổi không khung viền, kéo thả tự do bằng chuột/chạm */}
      <button
        type="button"
        style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
        className={`dmc-launcher${open ? ' is-open' : ''}${isDragging ? ' is-dragging' : ''}`}
        aria-label={open ? 'Đóng Trợ lý Bếp DailyMeal' : 'Mở Trợ lý Bếp DailyMeal (kéo để di chuyển)'}
        aria-expanded={open}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={handleLauncherClick}
      >
        <span className="dmc-launcher-mascot">
          <MascotAvatar className="dmc-mascot-img" />
        </span>
      </button>
    </div>
  )
}
