/**
 * @file components/chat/KitchenChatbot.jsx
 * @description Trợ lý Bếp DailyMeal nổi ở góc dưới bên phải màn hình, tích hợp Mascot Eco-AI Sprout Bot
 * tại 3 vị trí (Launcher, Header, Bong bóng tin nhắn Bot), kết nối dữ liệu thực đơn, tủ lạnh, gia đình & kho công thức thật.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Clock, ImagePlus, RotateCcw, Send, Sprout, X } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { chatApi, isValidChatSessionId } from '@/services'
import { recipesApi, sanitizeFoodImageUrl, stripDishEmoji } from '@/services/recipesApi'
import { getDishAllergyMatches, getUniqueAllergies } from '@/utils/allergies'
import { getSlotDishIds } from '@/utils/mealPlan'
import MascotAvatar from './MascotAvatar'

const CHAT_HISTORY_KEY = 'dm_kitchen_chat_history_v1'
const CHAT_SESSION_KEY = 'dm_kitchen_chat_session_id_v1'
const WELCOME_DISMISSED_KEY = 'dm_kitchen_chat_welcome_dismissed_v1'
const CHAT_POS_KEY = 'dm_kitchen_chat_pos_v2'
const MASCOT_SIZE = 76
const SAFE_EDGE = 16
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const ROTATING_BUBBLE_PROMPTS = [
  'Bạn cần mình giúp gì nào?',
  'Hôm nay nhà mình ăn gì?',
  'Cần gợi ý thực đơn 3 món không?',
  'Để mình lên danh sách đi chợ nhé!',
  'Hỏi mình cách nấu bất kỳ món nào!',
]

const QUICK_PROMPTS = [
  'Hôm nay nhà mình ăn gì?',
  'Món nấu nhanh dưới 30 phút',
  'Gợi ý món từ tủ lạnh',
  'Món canh thanh mát dễ nấu',
  'Kiểm tra dị ứng gia đình',
  'Đi chợ hôm nay thiếu gì?',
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

function getBasePromptIndex(activePage) {
  const path = typeof window !== 'undefined' ? window.location.pathname.toLowerCase() : ''
  if (activePage === 'plan' || path.includes('meal-planner') || path.includes('/plan')) return 2
  if (activePage === 'shopping' || path.includes('grocery') || path.includes('/shopping')) return 3
  if (activePage === 'cook' || path.includes('cooking') || path.includes('/cook')) return 4
  return 0
}

function getInitialWelcome() {
  return [
    {
      id: 'welcome-1',
      sender: 'bot',
      text: 'Chào bạn! Mình là Trợ lý Bếp DailyMeal. Bạn muốn tìm món ngon theo nguyên liệu sẵn có, lên gợi ý bữa cơm hôm nay hay kiểm tra món an toàn cho gia đình?',
      dishes: [],
      action: null,
    },
  ]
}

function loadSavedMessages() {
  try {
    const raw = localStorage.getItem(CHAT_HISTORY_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {
    // Bỏ qua lỗi JSON
  }
  return getInitialWelcome()
}

function loadWelcomeDismissed() {
  try {
    return localStorage.getItem(WELCOME_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

function loadSavedSessionId() {
  try {
    const raw = localStorage.getItem(CHAT_SESSION_KEY)
    return isValidChatSessionId(raw) ? raw : ''
  } catch {
    return ''
  }
}

export default function KitchenChatbot({ activePage = 'home', onShowRecipe, onNavigate }) {
  const { isAuthenticated } = useAuth()
  const {
    catalogDishes,
    dishCache,
    registerDishInCache,
    weekPlan,
    fridgeItems,
    ingredients,
    checked,
    members,
    mealProfile,
  } = useApp()
  const toast = useToast()

  const [open, setOpen] = useState(false)
  const [welcomeDismissed, setWelcomeDismissed] = useState(loadWelcomeDismissed)
  const [messages, setMessages] = useState(loadSavedMessages)
  const [chatSessionId, setChatSessionId] = useState(loadSavedSessionId)
  const [aiOnline, setAiOnline] = useState(false)
  const [draft, setDraft] = useState('')
  const [attachedImage, setAttachedImage] = useState(null)
  const [dragOverFile, setDragOverFile] = useState(false)
  const [zoomImage, setZoomImage] = useState(null)
  const [thinking, setThinking] = useState(false)
  const [sessionSeed] = useState(() => Math.floor(Math.random() * 1e6))
  const [viewport, setViewport] = useState(getViewportSize)
  const [pos, setPos] = useState(loadInitialPos)
  const [isDragging, setIsDragging] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [phraseOffset, setPhraseOffset] = useState(0)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const listEndRef = useRef(null)
  const inputRef = useRef(null)
  const fileInputRef = useRef(null)
  const promptsRef = useRef(null)
  const msgSeqRef = useRef(1)
  const abortStreamRef = useRef(null)
  const sessionLoadedRef = useRef(false)
  const dragRef = useRef({ active: false, pointerId: null, startX: 0, startY: 0, origX: 0, origY: 0 })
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
      if (chatSessionId) localStorage.setItem(CHAT_SESSION_KEY, chatSessionId)
      else localStorage.removeItem(CHAT_SESSION_KEY)
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [chatSessionId])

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

  // Tự động luân phiên đổi câu thoại gợi ý mỗi 4.5 giây khi chưa mở khung chat
  useEffect(() => {
    if (open || isHovered || isDragging) return undefined
    const timer = setInterval(() => {
      setPhraseOffset(prev => (prev + 1) % ROTATING_BUBBLE_PROMPTS.length)
    }, 4500)
    return () => clearInterval(timer)
  }, [open, isHovered, isDragging])

  const safeCatalog = useMemo(
    () => catalogDishes.filter(d => getDishAllergyMatches(d, members).length === 0),
    [catalogDishes, members]
  )

  useEffect(() => {
    try {
      const compact = messages.slice(-24).map(m => (m.image ? { ...m, image: null, hadImage: true } : m))
      localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(compact))
    } catch {
      // Bỏ qua lỗi bộ nhớ
    }
  }, [messages])

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      setTimeout(() => inputRef.current?.focus(), 80)
    }
  }, [open, messages.length, thinking])

  function dismissWelcome(e) {
    e.stopPropagation()
    setWelcomeDismissed(true)
    try {
      localStorage.setItem(WELCOME_DISMISSED_KEY, '1')
    } catch {
      // Bỏ qua
    }
  }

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
    return {
      id: d.id,
      name: stripDishEmoji(d.name),
      time: d.time || 20,
      category: d.category || 'Món gia đình',
    }
  }

  async function buildAssistantReply(rawText) {
    const q = rawText.trim().toLowerCase()
    const findDishById = id => dishCache[id] || catalogDishes.find(d => d.id === id) || null
    const activePool = safeCatalog.length > 0 ? safeCatalog : catalogDishes

    // 1. Hôm nay ăn gì / thực đơn hôm nay
    if (/(hôm nay|ăn gì|thực đơn|bữa cơm)/.test(q)) {
      const dow = new Date().getDay()
      const todayIdx = dow === 0 ? 6 : dow - 1
      const todayPlan = Array.isArray(weekPlan) ? weekPlan[todayIdx] : null
      const plannedDishes = todayPlan
        ? ['breakfast', 'lunch', 'dinner']
            .flatMap(slot => getSlotDishIds(todayPlan[slot]))
            .map(id => findDishById(id))
            .filter(Boolean)
        : []

      if (plannedDishes.length > 0) {
        return {
          text: `Thực đơn hôm nay của nhà mình đang có ${plannedDishes.length} bữa đã lên sẵn. Bạn có thể bấm thẳng vào món để vào bếp, hoặc xem toàn bộ lịch tuần nhé:`,
          dishes: plannedDishes.slice(0, 3).map(formatDishCard),
          action: { page: 'plan', label: 'Mở Lên thực đơn' },
        }
      }

      const picks = activePool.slice(0, 3).map(formatDishCard)
      return {
        text: 'Hôm nay thực đơn đang trống, mình chọn giúp nhà mình 3 món hài hòa và an toàn theo hồ sơ gia đình:',
        dishes: picks,
        action: { page: 'plan', label: 'Lên thực đơn tuần' },
      }
    }

    // 2. Món nấu nhanh <= 30 phút
    if (/(nhanh|30 phút|30p|15 phút|15p|ít thời gian)/.test(q)) {
      const quickList = activePool.filter(d => Number(d.time) > 0 && Number(d.time) <= 30).slice(0, 3)
      if (quickList.length > 0) {
        return {
          text: `Mình tìm thấy ${quickList.length} món nấu gọn trong khoảng ≤ 30 phút và an toàn cho cả nhà:`,
          dishes: quickList.map(formatDishCard),
          action: { page: 'recipes', label: 'Xem thêm ở Khám phá' },
        }
      }
    }

    // 2b. Món canh thanh mát dễ nấu
    if (/(món canh|thanh mát|canh dễ nấu)/.test(q)) {
      const soupList = activePool
        .filter(d => d.type === 'canh' || d.dishTypeName === 'soup' || /(canh|súp)/.test(stripDishEmoji(d.name).toLowerCase()))
        .slice(0, 3)
      if (soupList.length > 0) {
        return {
          text: `Đây là ${soupList.length} món canh thanh mát, dễ nấu và hợp mâm cơm gia đình:`,
          dishes: soupList.map(formatDishCard),
          action: { page: 'recipes', query: 'canh', label: 'Xem thêm món canh' },
        }
      }
    }

    // 3. Tủ lạnh / nguyên liệu sẵn có
    if (/(tủ lạnh|có sẵn|còn gì)/.test(q)) {
      if (fridgeItems.length === 0) {
        return {
          text: 'Tủ lạnh hiện chưa ghi nhận nguyên liệu nào có sẵn. Bạn có thể thêm nhanh nguyên liệu đang có trong mục Đi chợ → Tủ lạnh để mình lọc món chuẩn hơn nhé!',
          dishes: activePool.slice(0, 2).map(formatDishCard),
          action: { page: 'shopping', label: 'Mở Đi chợ & Tủ lạnh' },
        }
      }
      const matched = activePool
        .filter(d => {
          const text = (d.ingredients || [])
            .map(i => (typeof i === 'string' ? i : i?.ingredient_name || i?.name || ''))
            .join(' ')
            .toLowerCase()
          return fridgeItems.some(f => text.includes(f.toLowerCase()))
        })
        .slice(0, 3)

      if (matched.length > 0) {
        return {
          text: `Dựa trên ${fridgeItems.slice(0, 4).join(', ')} trong tủ lạnh, bạn có thể nấu ngay các món sau:`,
          dishes: matched.map(formatDishCard),
          action: null,
        }
      }
      return {
        text: `Tủ lạnh đang có ${fridgeItems.join(', ')}, nhưng trong danh sách gợi ý nhanh chưa có món khớp trực tiếp. Bạn thử tìm thêm trong kho công thức nhé!`,
        dishes: [],
        action: { page: 'recipes', label: 'Tìm trong kho công thức' },
      }
    }

    // 4. Dị ứng & Gia đình
    if (/(dị ứng|kiêng|gia đình|khẩu vị)/.test(q)) {
      const allergies = getUniqueAllergies(members)
      const excluded = Array.isArray(mealProfile?.excluded) ? mealProfile.excluded : []
      if (allergies.length === 0 && excluded.length === 0) {
        return {
          text: `Hồ sơ gia đình hiện có ${members.length} thành viên và chưa ghi nhận dị ứng nào. Bạn có thể cập nhật thêm khẩu vị từng người tại trang Gia đình.`,
          dishes: [],
          action: { page: 'family', label: 'Mở trang Gia đình' },
        }
      }
      return {
        text: `Hệ thống đang tự động lọc cho ${members.length} thành viên: tránh tuyệt đối ${allergies.length > 0 ? allergies.join(', ') : 'chưa có dị ứng'}${excluded.length > 0 ? ` và hạn chế ${excluded.join(', ')}` : ''}. Dưới đây là vài món an toàn cho cả nhà:`,
        dishes: safeCatalog.slice(0, 3).map(formatDishCard),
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
        res.items.forEach(item => registerDishInCache(item))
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

    return {
      text: `Mình chưa thấy công thức khớp với "${rawText.trim()}". Bạn thử nhập tên nguyên liệu ngắn hơn (VD: "thịt kho", "cá", "canh chua") hoặc mở kho công thức để lọc nhé:`,
      dishes: activePool.slice(0, 2).map(formatDishCard),
      action: { page: 'recipes', label: 'Khám phá kho công thức' },
    }
  }

  function handleImageFile(file) {
    if (!file) return
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      toast('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WEBP nhé.')
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast('Ảnh hơi lớn (> 5MB), bạn chọn ảnh nhẹ hơn giúp mình nhé.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachedImage({
          url: reader.result,
          name: file.name || 'anh-bep.jpg',
          sizeKb: Math.max(1, Math.round(file.size / 1024)),
        })
      }
    }
    reader.readAsDataURL(file)
  }

  function handlePasteImage(e) {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          e.preventDefault()
          handleImageFile(file)
          break
        }
      }
    }
  }

  function handleWindowDragOver(e) {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault()
      setDragOverFile(true)
    }
  }

  function handleWindowDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragOverFile(false)
    }
  }

  function handleWindowDrop(e) {
    e.preventDefault()
    setDragOverFile(false)
    const file = e.dataTransfer?.files?.[0]
    if (file && file.type.startsWith('image/')) {
      handleImageFile(file)
    } else if (file) {
      toast('Bạn thả đúng tệp hình ảnh (JPG, PNG, WEBP) giúp mình nhé.')
    }
  }

  async function submitPrompt(rawText, overrideImage = null) {
    const clean = String(rawText || '').trim()
    const pendingImg = overrideImage || attachedImage
    if ((!clean && !pendingImg) || thinking) return

    const userSeq = msgSeqRef.current++
    const userMsg = {
      id: `u-${sessionSeed}-${userSeq}`,
      sender: 'user',
      text: clean,
      image: pendingImg?.url || null,
      imageName: pendingImg?.name || '',
    }
    setMessages(prev => [...prev, userMsg])
    if (!overrideImage) {
      setDraft('')
      setAttachedImage(null)
    }
    setThinking(true)

    try {
      const activePool = safeCatalog.length > 0 ? safeCatalog : catalogDishes
      if (pendingImg && !clean) {
        const botSeq = msgSeqRef.current++
        setMessages(prev => [
          ...prev,
          {
            id: `b-${sessionSeed}-${botSeq}`,
            sender: 'bot',
            text: 'Mình đã nhận được hình ảnh của bạn! Bạn gõ thêm tên nguyên liệu hoặc món ăn trong ảnh (VD: "thịt ba chỉ", "cà chua", "cá hồi") để Trợ lý AI gợi ý công thức chuẩn nhé.',
            dishes: activePool.slice(0, 2).map(formatDishCard),
            action: { page: 'recipes', label: 'Tìm trong kho công thức' },
          },
        ])
        return
      }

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
            const mentionedDishes = extractMentionedDishes(finalReply)
            setMessages(prev =>
              prev.map(m =>
                m.id === botId
                  ? { ...m, text: finalReply, dishes: mentionedDishes, streaming: false }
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
                const mentionedDishes = extractMentionedDishes(syncRes.reply)
                setMessages(prev =>
                  prev.map(m =>
                    m.id === botId
                      ? { ...m, text: syncRes.reply, dishes: mentionedDishes, streaming: false }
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
          action: reply.action || null,
        },
      ])
    } finally {
      abortStreamRef.current = null
      setThinking(false)
    }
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
      try {
        localStorage.setItem(CHAT_POS_KEY, JSON.stringify(finalPos))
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

  const phraseIdx = (getBasePromptIndex(activePage) + phraseOffset) % ROTATING_BUBBLE_PROMPTS.length
  const activeSpeechText = ROTATING_BUBBLE_PROMPTS[phraseIdx]

  // Tính vị trí bung khung cửa sổ chat & hướng bong bóng thoại theo tọa độ mascot
  const mascotCenterX = pos.x + MASCOT_SIZE / 2
  const bubbleOnRight = mascotCenterX <= viewport.vw / 2
  const showBubble = !open && !isDragging && (!welcomeDismissed || isHovered)

  const winW = Math.min(390, Math.max(280, viewport.vw - 32))
  const winH = Math.min(540, Math.max(320, viewport.vh - 32))
  const openAbove = pos.y >= winH + 26 || pos.y > viewport.vh * 0.45
  const rawWinLeft = bubbleOnRight ? pos.x : pos.x + MASCOT_SIZE - winW
  const winLeft = Math.round(Math.max(SAFE_EDGE, Math.min(viewport.vw - winW - SAFE_EDGE, rawWinLeft)))
  const rawWinTop = openAbove ? pos.y - winH - 10 : pos.y + MASCOT_SIZE + 10
  const winTop = Math.round(Math.max(SAFE_EDGE, Math.min(viewport.vh - winH - SAFE_EDGE, rawWinTop)))

  const windowStyle = {
    width: `${winW}px`,
    height: `${winH}px`,
    left: `${winLeft}px`,
    top: `${winTop}px`,
    transformOrigin: `${openAbove ? 'bottom' : 'top'} ${bubbleOnRight ? 'left' : 'right'}`,
  }

  const bubbleMaxW = bubbleOnRight
    ? Math.max(160, viewport.vw - (pos.x + MASCOT_SIZE + 28))
    : Math.max(160, pos.x - 28)

  const bubbleStyle = {
    top: `${Math.round(pos.y + MASCOT_SIZE * 0.18)}px`,
    maxWidth: `${Math.min(250, bubbleMaxW)}px`,
    ...(bubbleOnRight
      ? { left: `${Math.round(pos.x + MASCOT_SIZE + 8)}px` }
      : { right: `${Math.round(viewport.vw - pos.x + 8)}px` }),
  }

  const hasUserMessages = messages.some(m => m.sender === 'user')
  const hasSendContent = Boolean(draft.trim() || attachedImage)

  return (
    <div className="dmc-root">
      {/* Cửa sổ khung chat định vị thông minh theo tọa độ mascot */}
      <section
        className={`dmc-window${open ? ' is-open' : ' is-closed'}${dragOverFile ? ' is-drop-target' : ''}`}
        style={windowStyle}
        role="dialog"
        aria-hidden={!open}
        aria-label="Trợ lý Bếp DailyMeal"
        onDragOver={handleWindowDragOver}
        onDragLeave={handleWindowDragLeave}
        onDrop={handleWindowDrop}
      >
        {dragOverFile && (
          <div className="dmc-drop-overlay" aria-hidden="true">
            <ImagePlus size={26} strokeWidth={1.8} />
            <span>Thả ảnh nguyên liệu hoặc món ăn vào đây</span>
          </div>
        )}

          {/* Vị trí 2: Header của khung cửa sổ Chat (viền chỉ khâu tạp dề) */}
          <header className="dmc-header">
            <div className="dmc-header-brand">
              <div className="dmc-header-avatar">
                <MascotAvatar className="dmc-mascot-img" />
              </div>
              <div className="dmc-header-copy">
                <strong>Trợ lý Bếp DailyMeal</strong>
                <span>
                  {isAuthenticated
                    ? aiOnline
                      ? 'Trợ lý AI trực tuyến · đồng bộ hồ sơ gia đình'
                      : 'Sẵn sàng gợi ý AI & tra cứu kho công thức'
                    : 'Sẵn sàng gợi ý thực đơn & công thức'}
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
                    Hỏi mình thực đơn hôm nay, mẹo nấu ăn hoặc gửi ảnh nguyên liệu để cùng tìm món ngon cho cả nhà.
                  </p>
                </div>
              )}

              {messages.map(msg => {
                if (msg.sender === 'user') {
                  return (
                    <div key={msg.id} className="dmc-row is-user">
                      <div className="dmc-bubble is-user">
                        {msg.image && (
                          <button
                            type="button"
                            className="dmc-bubble-img-btn"
                            onClick={() => setZoomImage({ url: msg.image, name: msg.imageName })}
                            aria-label="Phóng to hình ảnh đã gửi"
                          >
                            <img src={msg.image} alt={msg.imageName || 'Hình ảnh đính kèm'} />
                          </button>
                        )}
                        {msg.hadImage && !msg.image && (
                          <span className="dmc-img-archived">[Đã đính kèm hình ảnh]</span>
                        )}
                        {msg.text && <span>{msg.text}</span>}
                      </div>
                    </div>
                  )
                }

                return (
                  <div key={msg.id} className="dmc-row is-bot">
                    {/* Vị trí 3: Avatar bên cạnh từng tin nhắn trả lời của Bot (32x32) */}
                    <div className="dmc-msg-avatar">
                      <MascotAvatar className="dmc-mascot-img" />
                    </div>

                    <div className="dmc-bot-col">
                      <div className="dmc-bubble is-bot">
                        <p>{msg.text}</p>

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
                                    if (onShowRecipe) onShowRecipe(dish.id)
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
                                      {dish.time}p · {dish.category}
                                    </span>
                                  </div>
                                  <ArrowRight size={13} strokeWidth={2} className="dmc-dish-arrow" />
                                </button>
                              )
                            })}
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

              {thinking && (
                <div className="dmc-row is-bot">
                  <div className="dmc-msg-avatar is-thinking">
                    <MascotAvatar className="dmc-mascot-img" />
                  </div>
                  <div className="dmc-bubble is-bot dmc-typing">
                    <span>Đang chọn món ngon cho nhà mình</span>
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

          {/* Thanh xem trước ảnh đã chọn/dán trước khi gửi */}
          {attachedImage && (
            <div className="dmc-preview-strip">
              <div className="dmc-preview-thumb">
                <img src={attachedImage.url} alt={attachedImage.name} />
                <button
                  type="button"
                  className="dmc-preview-remove"
                  aria-label="Gỡ ảnh đính kèm"
                  onClick={() => setAttachedImage(null)}
                >
                  <X size={11} strokeWidth={2.4} />
                </button>
              </div>
              <div className="dmc-preview-meta">
                <strong>{attachedImage.name}</strong>
                <span>{attachedImage.sizeKb} KB · Nhấn Gửi để đính kèm</span>
              </div>
            </div>
          )}

          {/* Thanh nhập tin nhắn + Chèn ảnh (File / Drag&Drop / Paste) */}
          <form className="dmc-input-bar" onSubmit={handleFormSubmit}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={e => {
                const f = e.target.files?.[0]
                if (f) handleImageFile(f)
                e.target.value = ''
              }}
            />
            <button
              type="button"
              className="dmc-attach-btn"
              title="Đính kèm ảnh (JPG, PNG, WEBP ≤ 5MB)"
              aria-label="Đính kèm hình ảnh"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus size={18} strokeWidth={1.9} />
            </button>
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onPaste={handlePasteImage}
              placeholder="Hỏi món ăn, nguyên liệu hoặc dán ảnh..."
              aria-label="Nhập câu hỏi cho Trợ lý Bếp DailyMeal"
            />
            <button
              type="submit"
              className={`dmc-send-btn${hasSendContent ? ' is-ready' : ''}`}
              disabled={!hasSendContent || thinking}
              aria-label="Gửi tin nhắn"
            >
              <Send size={16} strokeWidth={2.1} />
            </button>
          </form>
        </section>

      {/* Lightbox phóng to ảnh đã gửi trong đoạn chat */}
      {zoomImage && (
        <div
          className="dmc-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh phóng to"
          onClick={() => setZoomImage(null)}
        >
          <button
            type="button"
            className="dmc-lightbox-close"
            aria-label="Đóng xem ảnh"
            onClick={() => setZoomImage(null)}
          >
            <X size={18} strokeWidth={2.2} />
          </button>
          <img
            src={zoomImage.url}
            alt={zoomImage.name || 'Ảnh phóng to'}
            onClick={e => e.stopPropagation()}
          />
        </div>
      )}

      {/* Bong bóng thoại tự động luân phiên đổi câu gợi ý (tự lật trái/phải theo vị trí mascot) */}
      {showBubble && (
        <div
          className={`dmc-speech-bubble${bubbleOnRight ? ' is-right' : ' is-left'}`}
          style={bubbleStyle}
          role="status"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <button
            key={phraseIdx}
            type="button"
            className="dmc-speech-text"
            onClick={() => {
              setOpen(true)
              setWelcomeDismissed(true)
            }}
          >
            {activeSpeechText}
          </button>
          <button
            type="button"
            className="dmc-welcome-close"
            aria-label="Ẩn lời chào"
            onClick={dismissWelcome}
          >
            <X size={11} strokeWidth={2.2} />
          </button>
        </div>
      )}

      {/* Vị trí 1: Mascot nổi không khung viền, kéo thả tự do bằng chuột/chạm */}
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
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={handleLauncherClick}
      >
        <span className="dmc-launcher-mascot">
          <MascotAvatar className="dmc-mascot-img" />
        </span>
      </button>
    </div>
  )
}
