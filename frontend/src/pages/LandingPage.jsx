/**
 * @file pages/LandingPage.jsx
 * @description Trang giới thiệu DailyMeal ("Hôm nay ăn gì?") dành cho khách chưa đăng nhập.
 * Bố cục phân vùng xen kẽ sáng – dịu mắt gồm: Hero Banner, 4 tiêu chí nổi bật, Đối tượng phù hợp,
 * Quy trình 4 bước, Bản xem trước gợi ý món trực tiếp từ CSDL, Kho công thức Bento và CTA đăng ký.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Menu,
  X,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useApp } from '@/context/AppContext'
import { recipesApi } from '@/services'
import BrandLogo from '@/components/common/BrandLogo'
import HighlightsShowcaseSection from '@/components/landing/HighlightsShowcaseSection'
import FourStepsSection from '@/components/landing/FourStepsSection'
import {
  BotanicalLeafSprig,
  StatBotanicalWatermark,
  TerracottaBrushUnderline,
  WarmDoubleBrushUnderline,
} from '@/components/landing/EditorialDecorations'
import {
  AudienceHomemakerEmblem,
  AudienceOfficeEmblem,
  AudienceStudentEmblem,
  FeatureNutritionShieldEmblem,
  FeatureRecipeBookEmblem,
  FeatureSmartCartEmblem,
} from '@/components/landing/FeatureEmblems'
import dishFallback from '@/assets/dish-fallback.svg'
import heroSlide1Img from '@/assets/landing-hero-slide-1-mam-com.jpg'
import heroSlide2Img from '@/assets/landing-hero-slide-3-canh-cua.jpg'
import heroSlide3Img from '@/assets/landing-hero-slide-3-banh-chung.jpg'
import heroSlide4Img from '@/assets/landing-hero-slide-4-pho-bo.jpg'
import heroSlide5Img from '@/assets/landing-hero-slide-5-banh-mi.jpg'
import ctaFeastImg from '@/assets/landing-cta-feast.jpg'
import audienceHomemakerImg from '@/assets/audience-homemaker.jpg'
import audienceStudentImg from '@/assets/audience-student.jpg'
import audienceOfficeImg from '@/assets/audience-office.jpg'

const CURRENT_YEAR = new Date().getFullYear()
const HERO_AUTOPLAY_MS = 5000

/**
 * Bộ 5 ảnh nền 16:9 luân chuyển ở Hero Banner (Box 1):
 * 1. Mâm cơm gia đình truyền thống
 * 2. Mâm cơm canh cua cá kho tộ
 * 3. Bánh chưng & củ kiệu truyền thống
 * 4. Phở bò truyền thống Việt Nam
 * 5. Bánh mì thịt Việt Nam
 * Toàn bộ 5 ảnh có tỷ lệ chuẩn 16:9 (1344×756) với mặt bàn gỗ kéo dài liền mạch sang bên trái
 * và mâm cơm/món ăn trọn vẹn bên phải; mỗi ảnh đi kèm `scrimTone` hài hòa với tông màu mặt bàn.
 */
const HERO_SLIDES = [
  {
    src: heroSlide1Img,
    alt: 'Mâm cơm gia đình Việt truyền thống gồm tôm rim thịt, đậu phụ rán vàng, rau muống luộc, cà pháo và canh rau muống',
    label: 'Mâm cơm gia đình truyền thống',
    position: 'right 54%',
    scrimTone: 'dark-wood',
  },
  {
    src: heroSlide2Img,
    alt: 'Mâm cơm nhà Việt với canh cua mồng tơi, cá kho tộ, sườn rim mặn ngọt, mực xào cà chua và rau luộc',
    label: 'Mâm cơm canh cua cá kho tộ',
    position: 'right center',
    scrimTone: 'dark-wood',
  },
  {
    src: heroSlide3Img,
    alt: 'Bánh chưng xanh truyền thống cắt miếng nhân đỗ xanh thịt mỡ ăn kèm củ kiệu muối chua',
    label: 'Bánh chưng củ kiệu truyền thống',
    position: 'right 52%',
    scrimTone: 'forest-wood',
  },
  {
    src: heroSlide4Img,
    alt: 'Tô phở bò truyền thống Việt Nam đầy đặn hành lá dùng kèm chanh ớt và giấm tỏi',
    label: 'Phở bò truyền thống Việt Nam',
    position: 'right 54%',
    scrimTone: 'warm-wood',
  },
  {
    src: heroSlide5Img,
    alt: 'Bánh mì thịt Việt Nam vỏ giòn rụm kẹp thịt xá xíu, chả lụa, rau mùi, dưa leo và đồ chua',
    label: 'Bánh mì thịt Việt Nam',
    position: 'right 46%',
    scrimTone: 'dark-wood',
  },
]

/* Bộ 3 ảnh đời sống đối tượng người dùng (phần mô tả & biểu tượng nằm ở cột trái để khung ảnh thoáng, cân đối) */
const AUDIENCE_CARDS = [
  {
    id: 'homemaker',
    img: audienceHomemakerImg,
    alt: 'Người nội trợ chuẩn bị rau củ tươi trong gian bếp sáng',
  },
  {
    id: 'student',
    img: audienceStudentImg,
    alt: 'Sinh viên thưởng thức bữa cơm tự nấu tại góc học tập',
  },
  {
    id: 'office',
    img: audienceOfficeImg,
    alt: 'Nhân viên văn phòng xem thực đơn bữa ăn lành mạnh trên điện thoại',
  },
]

/**
 * Các chủ đề thực tế trong CSDL (`dish_type_id` 1..4).
 * Dữ liệu được nạp động qua `GET /api/v1/recipes?dish_type_id=...` thay vì gán cứng `recipe_id`
 * để tránh lỗi 404 khi dữ liệu bảng `recipe` thay đổi giữa các môi trường.
 */
const PREVIEW_TOPICS = [
  { key: 'main',   label: 'Món mặn',         dishTypeId: 1 },
  { key: 'soup',   label: 'Món canh',        dishTypeId: 2 },
  { key: 'side',   label: 'Món rau & phụ',   dishTypeId: 3 },
  { key: 'staple', label: 'Cơm / Bún / Phở', dishTypeId: 4 },
]

/**
 * Chọn tối đa `count` món ăn khác biệt nhau từ một danh sách, ưu tiên món có ảnh thật sắc nét
 * (không dùng ảnh fallback) và tránh trùng tiền tố tên món.
 *
 * @param {Array<object>} pool - Danh sách món ăn ứng viên.
 * @param {number} count - Số lượng món cần chọn.
 * @param {Set<number|string>} [excludeIds] - Tập ID món cần tránh lặp lại.
 * @returns {Array<object>}
 */
function pickFeaturedRecipes(pool, count = 3, excludeIds = new Set()) {
  if (!Array.isArray(pool) || pool.length === 0) return []
  const withRealImage = pool.filter(d => d?.id && d.img && !String(d.img).includes('dish-fallback'))
  const fallbackPool = pool.filter(d => d?.id && (!d.img || String(d.img).includes('dish-fallback')))
  const ordered = [...withRealImage, ...fallbackPool]

  const picked = []
  const seenIds = new Set(excludeIds)
  const seenPrefixes = new Set()

  for (const dish of ordered) {
    if (picked.length >= count) break
    const prefix = String(dish.name || '')
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .join(' ')
    if (!seenIds.has(dish.id) && (!prefix || !seenPrefixes.has(prefix))) {
      picked.push(dish)
      seenIds.add(dish.id)
      if (prefix) seenPrefixes.add(prefix)
    }
  }

  // Bổ sung nếu danh sách ưu tiên chưa đủ số lượng yêu cầu
  if (picked.length < count) {
    for (const dish of ordered) {
      if (picked.length >= count) break
      if (!picked.some(item => item.id === dish.id)) {
        picked.push(dish)
      }
    }
  }

  return picked
}

export default function LandingPage() {
  const { openAuth } = useAuth()
  const { catalogDishes, totalRecipesCount } = useApp()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [heroSlide, setHeroSlide] = useState({ index: 0, tick: 0 })
  const [previewTab, setPreviewTab] = useState('main')
  const [previewByTopic, setPreviewByTopic] = useState({})
  const [showcasePool, setShowcasePool] = useState([])

  // Tự động luân chuyển 5 ảnh món ăn sau mỗi 5 giây; tôn trọng tùy chọn giảm chuyển động
  // của hệ điều hành và khởi động lại bộ đếm khi người dùng chủ động chọn chấm bất kỳ.
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = window.setTimeout(() => {
      setHeroSlide(prev => ({
        index: (prev.index + 1) % HERO_SLIDES.length,
        tick: prev.tick + 1,
      }))
    }, HERO_AUTOPLAY_MS)
    return () => window.clearTimeout(timer)
  }, [heroSlide.index, heroSlide.tick])

  function handleSelectHeroSlide(idx) {
    setHeroSlide(prev => ({ index: idx, tick: prev.tick + 1 }))
  }

  // Làm tròn mốc tối thiểu 2.500 công thức để con số giới thiệu đồng nhất và gọn đẹp
  const displayTotal = useMemo(() => {
    const count = totalRecipesCount > 0 ? totalRecipesCount : catalogDishes.length
    const displayCount = count > 2500 ? count : 2500
    return displayCount.toLocaleString('vi-VN')
  }, [totalRecipesCount, catalogDishes.length])

  const activeTopic = useMemo(
    () => PREVIEW_TOPICS.find(t => t.key === previewTab) || PREVIEW_TOPICS[0],
    [previewTab]
  )

  // Nạp động danh sách món theo `dish_type_id` của tab đang chọn (có cache theo tab, không hardcode ID)
  useEffect(() => {
    if (previewByTopic[activeTopic.key]) return undefined

    let active = true
    recipesApi
      .list({ dish_type_id: activeTopic.dishTypeId, page: 1, limit: 12 })
      .then(({ items }) => {
        if (!active) return
        const picked = pickFeaturedRecipes(items, 3)
        setPreviewByTopic(prev => ({ ...prev, [activeTopic.key]: picked }))
      })
      .catch(() => {
        if (!active) return
        setPreviewByTopic(prev => ({ ...prev, [activeTopic.key]: [] }))
      })

    return () => {
      active = false
    }
  }, [activeTopic, previewByTopic])

  // Nạp 1 lượt danh sách đại diện cho lưới Bento Kho công thức (không phụ thuộc ID cố định)
  useEffect(() => {
    let active = true
    recipesApi
      .list({ page: 1, limit: 24 })
      .then(({ items }) => {
        if (active && Array.isArray(items) && items.length > 0) {
          setShowcasePool(items)
        }
      })
      .catch(() => {
        // Fallback tự động sang `catalogDishes` ở useMemo phía dưới
      })

    return () => {
      active = false
    }
  }, [])

  const previewRecipes = useMemo(() => {
    const cached = previewByTopic[activeTopic.key]
    if (Array.isArray(cached) && cached.length > 0) return cached
    const localPool = catalogDishes.filter(
      d => Number(d.dish_type_id ?? d.dishTypeId) === activeTopic.dishTypeId
    )
    return pickFeaturedRecipes(localPool.length > 0 ? localPool : catalogDishes, 3)
  }, [activeTopic, previewByTopic, catalogDishes])

  const showcaseRecipes = useMemo(() => {
    const usedInPreview = new Set(previewRecipes.map(d => d.id))
    const primaryPool = showcasePool.length > 0 ? showcasePool : catalogDishes
    const picked = pickFeaturedRecipes(primaryPool, 3, usedInPreview)
    if (picked.length === 3) return picked
    return pickFeaturedRecipes(catalogDishes, 3)
  }, [showcasePool, catalogDishes, previewRecipes])

  function handleOpenAuth(mode) {
    setMobileMenuOpen(false)
    openAuth(mode)
  }

  /**
   * Cuộn mượt tới đúng phân vùng mục tiêu qua `scrollIntoView` (kết hợp `scroll-margin-top`
   * và `min-height` theo `--lp-viewport-h` để luôn căn chuẩn ngay dưới Header trên mọi tỷ lệ `zoom`).
   *
   * @param {import('react').MouseEvent} e - Sự kiện click trên liên kết neo.
   * @param {string} sectionId - ID phân vùng cần cuộn tới (không gồm dấu `#`).
   */
  function handleScrollToSection(e, sectionId) {
    const target = document.getElementById(sectionId)
    if (!target) return
    e.preventDefault()
    setMobileMenuOpen(false)

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
    if (window.history?.replaceState) {
      window.history.replaceState(null, '', `#${sectionId}`)
    }
  }

  return (
    <div className="lp-root">
      {/* 1. Sticky Navigation Header */}
      <header className="lp-header">
        <div className="lp-container lp-header-inner">
          <button
            type="button"
            className="lp-brand"
            aria-label="DailyMeal — Hôm nay ăn gì, cuộn lên đầu trang"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <BrandLogo size="header" />
          </button>

          <nav className="lp-nav" aria-label="Điều hướng trang giới thiệu">
            <a href="#features" onClick={e => handleScrollToSection(e, 'features')}>Tính năng</a>
            <a href="#solutions" onClick={e => handleScrollToSection(e, 'solutions')}>Giải pháp</a>
            <a href="#how-it-works" onClick={e => handleScrollToSection(e, 'how-it-works')}>Cách hoạt động</a>
            <a href="#preview" onClick={e => handleScrollToSection(e, 'preview')}>Gợi ý món</a>
            <a href="#catalog" onClick={e => handleScrollToSection(e, 'catalog')}>Kho món ăn</a>
          </nav>

          <div className="lp-header-actions">
            <button
              type="button"
              id="lp-btn-login"
              className="lp-btn-ghost"
              onClick={() => handleOpenAuth('login')}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              id="lp-btn-register"
              className="lp-btn-primary"
              onClick={() => handleOpenAuth('register')}
            >
              Thử ngay
              <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            className="lp-menu-toggle"
            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(v => !v)}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <div className={`lp-mobile-drawer ${mobileMenuOpen ? 'is-open' : ''}`}>
          <div className="lp-mobile-links">
            <a href="#features" onClick={e => handleScrollToSection(e, 'features')}>Tính năng</a>
            <a href="#solutions" onClick={e => handleScrollToSection(e, 'solutions')}>Giải pháp</a>
            <a href="#how-it-works" onClick={e => handleScrollToSection(e, 'how-it-works')}>Cách hoạt động</a>
            <a href="#preview" onClick={e => handleScrollToSection(e, 'preview')}>Gợi ý món</a>
            <a href="#catalog" onClick={e => handleScrollToSection(e, 'catalog')}>Kho món ăn</a>
          </div>
          <div className="lp-mobile-auth">
            <button type="button" className="lp-btn-outline" onClick={() => handleOpenAuth('login')}>
              Đăng nhập
            </button>
            <button type="button" className="lp-btn-primary" onClick={() => handleOpenAuth('register')}>
              Đăng ký ngay
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* 2. Hero Section */}
        <section className="lp-hero">
          <div className="lp-container">
            <div className="lp-hero-banner">
              <div className="lp-hero-slides">
                {HERO_SLIDES.map((slide, idx) => {
                  const isActive = heroSlide.index === idx
                  return (
                    <img
                      key={slide.label}
                      src={slide.src}
                      alt={slide.alt}
                      className={`lp-hero-slide ${isActive ? 'is-active' : ''}`}
                      style={{ objectPosition: slide.position }}
                      aria-hidden={!isActive}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                    />
                  )
                })}
                <div
                  className="lp-hero-scrim"
                  data-tone={HERO_SLIDES[heroSlide.index]?.scrimTone || 'dark-wood'}
                  aria-hidden="true"
                />
              </div>

              <div className="lp-hero-content">
                <h1 className="lp-hero-h1">Hôm nay ăn gì?</h1>
                <p className="lp-hero-subhead">Để DailyMeal chọn giúp bạn!</p>
                <p className="lp-hero-desc">
                  Một mâm cơm gia đình trọn vẹn gồm món mặn, canh và rau — được cá nhân hóa theo
                  khẩu vị, nguyên liệu có sẵn và nhu cầu dinh dưỡng của từng thành viên.
                </p>

                <div className="lp-hero-ctas">
                  <button
                    type="button"
                    id="lp-hero-cta-start"
                    className="lp-btn-primary lp-hero-btn-primary"
                    onClick={() => handleOpenAuth('register')}
                  >
                    Bắt đầu miễn phí
                    <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />
                  </button>
                  <a
                    href="#features"
                    className="lp-hero-btn-outline"
                    onClick={e => handleScrollToSection(e, 'features')}
                  >
                    Tìm hiểu thêm
                    <ArrowDown size={16} strokeWidth={2} aria-hidden="true" />
                  </a>
                </div>

                <div className="lp-hero-trust">
                  <span className="lp-trust-item">
                    <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
                    Miễn phí sử dụng
                  </span>
                  <span className="lp-trust-item">
                    <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
                    {displayTotal}+ công thức Việt
                  </span>
                  <span className="lp-trust-item">
                    <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
                    Tự động tạo danh sách đi chợ
                  </span>
                </div>
              </div>

              <div
                className="lp-hero-dots"
                role="group"
                aria-label="Chọn hình ảnh món ăn giới thiệu"
              >
                {HERO_SLIDES.map((slide, idx) => {
                  const isActive = heroSlide.index === idx
                  return (
                    <button
                      key={slide.label}
                      type="button"
                      className={`lp-hero-dot ${isActive ? 'is-active' : ''}`}
                      aria-label={`Món ăn ${idx + 1}: ${slide.label}`}
                      aria-pressed={isActive}
                      onClick={() => handleSelectHeroSlide(idx)}
                    />
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Value Highlights — ĐIỂM SÁNG DAILYMEAL (Lưới Bento 2×2 pastel) */}
        <HighlightsShowcaseSection />

        {/* 4. Target Audience — Giải pháp cho mọi bữa ăn trong gia đình */}
        <section id="solutions" className="lp-section lp-section-tint">
          <div className="lp-container lp-audience-grid">
            <div className="lp-audience-copy">
              <h2 className="lp-h2 lp-h2--decorated">
                Giải pháp cho{' '}
                <span className="lp-h2-accent">
                  mọi bữa ăn
                  <WarmDoubleBrushUnderline className="lp-brush-underline--full" />
                  <BotanicalLeafSprig />
                </span>
                <br />
                trong gia đình
              </h2>

              <ul className="lp-audience-highlights">
                <li>
                  <span className="lp-audience-hl-ico" aria-hidden="true">
                    <AudienceHomemakerEmblem size={26} />
                  </span>
                  <div className="lp-audience-hl-text">
                    <strong>Người nội trợ bận rộn</strong>
                    <span>Cần đổi vị mỗi ngày cho bữa cơm gia đình</span>
                  </div>
                </li>
                <li>
                  <span className="lp-audience-hl-ico" aria-hidden="true">
                    <AudienceStudentEmblem size={26} />
                  </span>
                  <div className="lp-audience-hl-text">
                    <strong>Sinh viên, người mới tập nấu</strong>
                    <span>Cần công thức định lượng rõ từng bước</span>
                  </div>
                </li>
                <li>
                  <span className="lp-audience-hl-ico" aria-hidden="true">
                    <AudienceOfficeEmblem size={26} />
                  </span>
                  <div className="lp-audience-hl-text">
                    <strong>Người đi làm bận rộn</strong>
                    <span>Hay phân vân &ldquo;hôm nay ăn gì?&rdquo; mỗi chiều</span>
                  </div>
                </li>
              </ul>

              <button
                type="button"
                className="lp-btn-primary"
                onClick={() => handleOpenAuth('register')}
              >
                Khám phá ngay
                <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>

            {/* Bộ 3 khung ảnh đời sống toàn phần cân đối với cột nội dung bên trái */}
            <div className="lp-audience-cards">
              {AUDIENCE_CARDS.map(({ id, img, alt }) => (
                <figure key={id} className="lp-audience-card">
                  <img src={img} alt={alt} loading="lazy" />
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* 5. 4-Step Process — Chỉ với 4 bước đơn giản (Mốc số xanh + 4 thẻ pastel minh họa) */}
        <FourStepsSection />

        {/* 6. Interactive Live Product Preview (Nền xanh dịu — tách rõ với bước 4) */}
        <section id="preview" className="lp-section lp-section-tint">
          <div className="lp-container lp-preview-grid">
            <div className="lp-preview-shell" aria-label="Bản xem trước tương tác kho món ăn DailyMeal">
              <div className="lp-preview-bar">
                <span className="lp-preview-brand">
                  <BrandLogo size="preview" />
                </span>
              </div>

              <div className="lp-preview-tabs" role="tablist" aria-label="Chọn chủ đề món ăn">
                {PREVIEW_TOPICS.map(tab => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={previewTab === tab.key}
                    className={`lp-preview-tab ${previewTab === tab.key ? 'is-active' : ''}`}
                    onClick={() => setPreviewTab(tab.key)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="lp-preview-cards">
                {previewRecipes.length > 0
                  ? previewRecipes.map(dish => (
                      <button
                        key={dish.id}
                        type="button"
                        className="lp-preview-dish"
                        onClick={() => handleOpenAuth('register')}
                      >
                        <img
                          className="lp-preview-dish-img"
                          src={dish.img || dishFallback}
                          alt={dish.name}
                          loading="lazy"
                          onError={e => {
                            e.currentTarget.src = dishFallback
                          }}
                        />
                        <div className="lp-preview-dish-body">
                          <div className="lp-preview-dish-name">{dish.name}</div>
                        </div>
                      </button>
                    ))
                  : activeTopic.ids.map(id => (
                      <div key={id} className="lp-preview-dish lp-preview-skeleton" aria-hidden="true">
                        <div className="lp-preview-dish-img" />
                        <div className="lp-preview-dish-body">
                          <div className="lp-skel-line" />
                          <div className="lp-skel-line is-short" />
                        </div>
                      </div>
                    ))}
              </div>
            </div>

            <div className="lp-preview-copy">
              <h2 className="lp-h2 lp-h2--decorated">
                Gợi ý thông minh,
                <br />
                <span className="lp-h2-accent">
                  phù hợp{' '}
                  <span className="lp-h2-underlined">
                    với bạn
                    <WarmDoubleBrushUnderline className="lp-brush-underline--tail" />
                  </span>
                  <BotanicalLeafSprig />
                </span>
              </h2>

              <div className="lp-feature-points">
                <div className="lp-feature-point">
                  <div className="lp-feature-point-ico" aria-hidden="true">
                    <FeatureRecipeBookEmblem size={26} />
                  </div>
                  <div>
                    <strong>Thực đơn phong phú, dễ nấu tại nhà</strong>
                    <span>Định lượng nguyên liệu rõ ràng và hướng dẫn từng bước trực quan.</span>
                  </div>
                </div>
                <div className="lp-feature-point">
                  <div className="lp-feature-point-ico" aria-hidden="true">
                    <FeatureNutritionShieldEmblem size={26} />
                  </div>
                  <div>
                    <strong>Cân bằng dinh dưỡng (mặn – canh – rau)</strong>
                    <span>Cảnh báo tự động với các nguyên liệu dị ứng của thành viên gia đình.</span>
                  </div>
                </div>
                <div className="lp-feature-point">
                  <div className="lp-feature-point-ico" aria-hidden="true">
                    <FeatureSmartCartEmblem size={26} />
                  </div>
                  <div>
                    <strong>Danh sách đi chợ thông minh theo quầy</strong>
                    <span>Tự động tổng hợp nguyên liệu từ thực đơn đã chốt và phân loại theo từng quầy chợ, tránh mua thừa hay quên gia vị.</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="lp-btn-primary"
                onClick={() => handleOpenAuth('register')}
              >
                Trải nghiệm ngay
                <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* 7. Live Recipe Catalog Showcase (Nền kem sáng — xen kẽ nhịp điệu sau vùng Gợi ý món) */}
        <section id="catalog" className="lp-section">
          <div className="lp-container lp-catalog-grid">
            <div>
              <h2 className="lp-h2 lp-h2--decorated lp-h2--catalog">
                Khám phá{' '}
                <span className="lp-h2-accent">
                  hàng nghìn món ngon
                  <TerracottaBrushUnderline />
                  <BotanicalLeafSprig />
                </span>
                <br />
                từ truyền thống đến hiện đại
              </h2>
              <p className="lp-lead">
                Từ mâm cơm gia đình thân quen đến các món đổi vị cuối tuần — tất cả đều có định
                lượng và hướng dẫn rõ ràng.
              </p>
              <div style={{ marginTop: 26 }}>
                <button
                  type="button"
                  className="lp-btn-primary"
                  onClick={() => handleOpenAuth('register')}
                >
                  Khám phá kho công thức
                  <ArrowRight size={16} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="lp-bento-grid">
              {showcaseRecipes.map(dish => (
                <button
                  key={dish.id}
                  type="button"
                  className="lp-bento-dish"
                  aria-label={`Khám phá công thức ${dish.name}`}
                  onClick={() => handleOpenAuth('register')}
                >
                  <img
                    src={dish.img || dishFallback}
                    alt={dish.name}
                    loading="lazy"
                    onError={e => {
                      e.currentTarget.src = dishFallback
                    }}
                  />
                </button>
              ))}

              <div className="lp-bento-stat">
                <StatBotanicalWatermark />
                <div className="lp-bento-stat-num">{displayTotal}+</div>
                <div className="lp-bento-stat-label">Món ăn đa dạng</div>
                <div className="lp-bento-stat-sub">
                  Kèm 480+ nguyên liệu chuẩn hóa và bộ lọc theo thời gian nấu, nhóm món.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 8. Final CTA Full-Bleed Band (Tràn viền toàn khung, không bọc box bo góc thừa) */}
        <section className="lp-cta-banner" aria-label="Bắt đầu sử dụng DailyMeal">
          <div className="lp-cta-media" aria-hidden="true">
            <img
              src={ctaFeastImg}
              alt=""
              className="lp-cta-bg-img"
              loading="lazy"
            />
            <div className="lp-cta-scrim" />
          </div>

          <div className="lp-container lp-cta-inner">
            <div className="lp-cta-content">
              <h2>
                Hôm nay ăn gì?
                <br />
                Đã có DailyMeal lo!
              </h2>
              <p>
                Đăng ký miễn phí ngay hôm nay để nhận thực đơn cân bằng, danh sách đi chợ gọn gàng
                và hàng nghìn công thức nấu ăn chuẩn vị gia đình Việt.
              </p>
              <div className="lp-cta-actions">
                <button
                  type="button"
                  id="lp-cta-register"
                  className="lp-btn-cta-primary"
                  onClick={() => handleOpenAuth('register')}
                >
                  Đăng ký miễn phí
                  <ArrowRight size={17} strokeWidth={2.2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  id="lp-cta-login"
                  className="lp-btn-cta-outline"
                  onClick={() => handleOpenAuth('login')}
                >
                  Đăng nhập
                </button>
              </div>
            </div>
          </div>

          <div className="lp-cta-emote" aria-hidden="true">
            <svg
              className="lp-cta-emote-arrow"
              viewBox="0 0 64 46"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M8 41C13 24 27 14 54 15"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M45 8L55.5 15.2L44.5 23"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="lp-cta-emote-text">
              <span>Ăn ngon hơn,</span>
              <span className="lp-cta-emote-line2">
                Sống vui hơn!
                <svg
                  className="lp-cta-emote-heart"
                  viewBox="0 0 28 26"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M14 23.2C14 23.2 3.2 16.4 2.6 9.3C2.2 4.8 5.8 2 9.5 2.4C11.9 2.7 13.4 4.5 14 6.2C14.6 4.5 16.4 2.4 19 2.4C22.7 2.4 25.8 5.4 25.4 9.6C24.7 16.5 14 23.2 14 23.2Z"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="lp-footer">
        <div className="lp-container">
          <div className="lp-footer-grid">
            <div>
              <div className="lp-footer-brand">
                <BrandLogo size="header" theme="light" />
              </div>
              <p className="lp-footer-desc">
                Trợ lý bữa ăn thông minh giúp gia đình Việt lên thực đơn cân bằng, đi chợ gọn nhẹ và
                vào bếp vui hơn mỗi ngày.
              </p>
            </div>

            <div className="lp-footer-col">
              <h4>Khám phá</h4>
              <div className="lp-footer-links">
                <a href="#features" onClick={e => handleScrollToSection(e, 'features')}>Điểm nổi bật</a>
                <a href="#solutions" onClick={e => handleScrollToSection(e, 'solutions')}>Giải pháp</a>
                <a href="#how-it-works" onClick={e => handleScrollToSection(e, 'how-it-works')}>Cách hoạt động</a>
                <a href="#preview" onClick={e => handleScrollToSection(e, 'preview')}>Gợi ý món ăn</a>
                <a href="#catalog" onClick={e => handleScrollToSection(e, 'catalog')}>Kho công thức</a>
              </div>
            </div>

            <div className="lp-footer-col">
              <h4>Tài khoản</h4>
              <div className="lp-footer-links">
                <button type="button" onClick={() => handleOpenAuth('login')}>Đăng nhập</button>
                <button type="button" onClick={() => handleOpenAuth('register')}>Đăng ký miễn phí</button>
              </div>
            </div>

            <div className="lp-footer-col">
              <h4>Liên hệ</h4>
              <div className="lp-footer-links">
                <a href="mailto:dailymeal.noreply@gmail.com">dailymeal.noreply@gmail.com</a>
                <span>Thứ 2 – Chủ nhật · 08:00 – 21:00</span>
              </div>
            </div>
          </div>

          <div className="lp-footer-bottom">
            <span>© {CURRENT_YEAR} DailyMeal — Bữa cơm ngon, hạnh phúc hơn.</span>
            <span>Thiết kế tối ưu cho bữa cơm gia đình Việt</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
