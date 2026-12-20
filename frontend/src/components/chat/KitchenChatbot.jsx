/**
 * @file components/chat/KitchenChatbot.jsx
 * @description Trợ lý Bếp DailyMeal nổi ở góc dưới bên phải màn hình, tích hợp Mascot Eco-AI Sprout Bot
 * tại 3 vị trí (Launcher, Header, Bong bóng tin nhắn Bot), kết nối dữ liệu thực đơn, tủ lạnh, gia đình & kho công thức thật.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Clock, RotateCcw, Send, X } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { recipesApi, stripDishEmoji } from '@/services/recipesApi'
import { getDishAllergyMatches, getUniqueAllergies } from '@/utils/allergies'
import MascotAvatar from './MascotAvatar'

const CHAT_HISTORY_KEY = 'dm_kitchen_chat_history_v1'
const WELCOME_DISMISSED_KEY = 'dm_kitchen_chat_welcome_dismissed_v1'

const QUICK_PROMPTS = [
  'Hôm nay nhà mình ăn gì?',
  'Món nấu nhanh dưới 30 phút',
  'Gợi ý món từ tủ lạnh',
  'Kiểm tra dị ứng gia đình',
]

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

export default function KitchenChatbot({ onShowRecipe, onNavigate }) {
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

  const [open, setOpen] = useState(false)
  const [welcomeDismissed, setWelcomeDismissed] = useState(loadWelcomeDismissed)
  const [messages, setMessages] = useState(loadSavedMessages)
  const [draft, setDraft] = useState('')
  const [thinking, setThinking] = useState(false)
  const [sessionSeed] = useState(() => Math.floor(Math.random() * 1e6))
  const listEndRef = useRef(null)
  const inputRef = useRef(null)
  const msgSeqRef = useRef(1)

  const safeCatalog = useMemo(
    () => catalogDishes.filter(d => getDishAllergyMatches(d, members).length === 0),
    [catalogDishes, members]
  )

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(messages.slice(-24)))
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

  function handleResetChat() {
    setMessages(getInitialWelcome())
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
        ? ['breakfast', 'lunch', 'dinner'].map(slot => findDishById(todayPlan[slot])).filter(Boolean)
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
      setThinking(false)
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault()
    submitPrompt(draft)
  }

  return (
    <div className="dmc-root">
      {/* Cửa sổ khung chat */}
      {open && (
        <section
          className="dmc-window"
          role="dialog"
          aria-label="Trợ lý Bếp DailyMeal"
        >
          {/* Vị trí 2: Header của khung cửa sổ Chat */}
          <header className="dmc-header">
            <div className="dmc-header-brand">
              <div className="dmc-header-avatar">
                <MascotAvatar className="dmc-mascot-img" />
              </div>
              <div className="dmc-header-copy">
                <strong>Trợ lý Bếp DailyMeal</strong>
                <span>Sẵn sàng gợi ý thực đơn &amp; công thức</span>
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

          {/* Danh sách tin nhắn */}
          <div className="dmc-messages">
            {messages.map(msg => {
              if (msg.sender === 'user') {
                return (
                  <div key={msg.id} className="dmc-row is-user">
                    <div className="dmc-bubble is-user">{msg.text}</div>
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
                          {msg.dishes.map(dish => (
                            <button
                              key={dish.id}
                              type="button"
                              className="dmc-dish-chip"
                              onClick={() => {
                                if (onShowRecipe) onShowRecipe(dish.id)
                                if (window.innerWidth <= 640) setOpen(false)
                              }}
                            >
                              <div className="dmc-dish-chip-copy">
                                <strong>{dish.name}</strong>
                                <span>
                                  <Clock size={11} strokeWidth={2} />
                                  {dish.time}p · {dish.category}
                                </span>
                              </div>
                              <ArrowRight size={13} strokeWidth={2} />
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

            {thinking && (
              <div className="dmc-row is-bot">
                <div className="dmc-msg-avatar">
                  <MascotAvatar className="dmc-mascot-img" />
                </div>
                <div className="dmc-bubble is-bot dmc-typing">
                  <span>Đang tìm món phù hợp cho gia đình…</span>
                </div>
              </div>
            )}

            <div ref={listEndRef} />
          </div>

          {/* Gợi ý nhanh */}
          <div className="dmc-prompts" aria-label="Câu hỏi gợi ý nhanh">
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

          {/* Thanh nhập tin nhắn */}
          <form className="dmc-input-bar" onSubmit={handleFormSubmit}>
            <input
              ref={inputRef}
              type="text"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              placeholder="Hỏi món ăn, nguyên liệu hoặc thực đơn..."
              aria-label="Nhập câu hỏi cho Trợ lý Bếp DailyMeal"
            />
            <button
              type="submit"
              className="dmc-send-btn"
              disabled={!draft.trim() || thinking}
              aria-label="Gửi tin nhắn"
            >
              <Send size={16} strokeWidth={2.1} />
            </button>
          </form>
        </section>
      )}

      {/* Vị trí 1: Nút mở Chatbot nổi góc dưới bên phải + Pill chào đóng được */}
      <div className="dmc-launcher-wrap">
        {!open && !welcomeDismissed && (
          <div className="dmc-welcome-pill" role="status">
            <button
              type="button"
              className="dmc-welcome-text"
              onClick={() => {
                setOpen(true)
                setWelcomeDismissed(true)
              }}
            >
              Hôm nay nhà mình ăn gì?
            </button>
            <button
              type="button"
              className="dmc-welcome-close"
              aria-label="Ẩn lời chào"
              onClick={dismissWelcome}
            >
              <X size={12} strokeWidth={2.2} />
            </button>
          </div>
        )}

        <button
          type="button"
          className={`dmc-launcher${open ? ' is-open' : ''}`}
          aria-label={open ? 'Đóng Trợ lý Bếp DailyMeal' : 'Mở Trợ lý Bếp DailyMeal'}
          aria-expanded={open}
          onClick={() => setOpen(prev => !prev)}
        >
          <MascotAvatar className="dmc-mascot-img" />
          <span className="dmc-online-dot" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
