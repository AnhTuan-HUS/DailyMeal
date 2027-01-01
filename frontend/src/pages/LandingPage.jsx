/**
 * @file pages/LandingPage.jsx
 * @description Trang giới thiệu DailyMeal ("Hôm nay ăn gì?") dành cho khách chưa đăng nhập.
 * Bố cục phân vùng xen kẽ sáng – dịu mắt gồm: Hero Banner, 4 tiêu chí nổi bật, Đối tượng phù hợp,
 * Quy trình 4 bước, Bản xem trước gợi ý món trực tiếp từ CSDL, Kho công thức Bento và CTA đăng ký.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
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
import RecipeQuickViewModal from '@/components/recipe/RecipeQuickViewModal'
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
import heroSlide1Img from '@/assets/landing-hero-wide-1-mam-com.jpg'
import heroSlide2Img from '@/assets/landing-hero-wide-2-canh-cua.jpg'
import heroSlide3Img from '@/assets/landing-hero-wide-3-banh-chung.jpg'
import heroSlide4Img from '@/assets/landing-hero-wide-4-pho-bo.jpg'
import heroSlide5Img from '@/assets/landing-hero-wide-5-banh-mi.jpg'
import closingFeastImg from '@/assets/landing-closing-feast.jpg'
import audienceHomemakerImg from '@/assets/audience-homemaker.jpg'
import audienceStudentImg from '@/assets/audience-student.jpg'
import audienceOfficeImg from '@/assets/audience-office.jpg'

const CURRENT_YEAR = new Date().getFullYear()
const HERO_AUTOPLAY_MS = 5000

/**
 * Bộ 5 ảnh nền góc rộng 2.4:1 (1824×760) luân chuyển ở Hero Banner full-bleed (Box 1):
 * 1. Mâm cơm gia đình truyền thống
 * 2. Mâm cơm canh cua cá kho tộ
 * 3. Bánh chưng & củ kiệu truyền thống
 * 4. Phở bò truyền thống Việt Nam
 * 5. Bánh mì thịt Việt Nam
 * Khớp tỷ lệ màn hình tràn viền để toàn bộ mâm cơm/món ăn bên phải hiển thị trọn vẹn 100%
 * không bị cắt mép trên/dưới, còn mặt bàn gỗ kéo dài liền mạch sang trái cho cụm chữ tiêu đề.
 */
const HERO_SLIDES = [
  {
    src: heroSlide1Img,
    alt: 'Mâm cơm gia đình Việt truyền thống gồm tôm rim thịt, đậu phụ rán vàng, rau muống luộc, cà pháo và canh rau muống',
    label: 'Mâm cơm gia đình truyền thống',
    position: 'right center',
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
    position: 'right center',
    scrimTone: 'forest-wood',
  },
  {
    src: heroSlide4Img,
    alt: 'Tô phở bò truyền thống Việt Nam đầy đặn hành lá dùng kèm chanh ớt và giấm tỏi',
    label: 'Phở bò truyền thống Việt Nam',
    position: 'right center',
    scrimTone: 'warm-wood',
  },
  {
    src: heroSlide5Img,
    alt: 'Bánh mì thịt Việt Nam vỏ giòn rụm kẹp thịt xá xíu, chả lụa, rau mùi, dưa leo và đồ chua',
    label: 'Bánh mì thịt Việt Nam',
    position: 'right center',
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
 * Các chủ đề thực tế trong CSDL (`dish_type_id` 1..4) kèm danh sách `featuredIds`
 * đã được tuyển chọn trực tiếp từ bảng `recipe` (ảnh thật sắc nét, không dính watermark,
 * đúng nhóm món). Nếu môi trường CSDL khác không có đủ ID, hệ thống tự động dự phòng
 * sang `GET /api/v1/recipes?dish_type_id=...`.
 */
const PREVIEW_TOPICS = [
  { key: 'main',   label: 'Món mặn',         dishTypeId: 1, featuredIds: [836, 925, 1356] },
  { key: 'soup',   label: 'Món canh',        dishTypeId: 2, featuredIds: [143, 60, 110] },
  { key: 'side',   label: 'Món rau & phụ',   dishTypeId: 3, featuredIds: [2242, 1828, 2387] },
  { key: 'staple', label: 'Cơm / Bún / Phở', dishTypeId: 4, featuredIds: [983, 628, 980] },
]

/**
 * 3 món ăn nổi bật, đa dạng sắc màu cho lưới Bento "2.500+ Món ăn đa dạng"
 * (Bí đỏ hấp chả cá, Xôi thịt kho trứng, Bún đậu hũ sốt nước tương chua cay — không trùng tab Gợi ý món).
 */
const SHOWCASE_FEATURED_IDS = [299, 984, 1827]

/**
 * Tải song song danh sách món ăn tuyển chọn theo `featuredIds`; nếu thiếu so với số lượng cần thiết
 * sẽ tự động bổ sung từ nguồn dự phòng `fallbackLoader` để không bao giờ hiển thị trống hoặc lỗi 404.
 *
 * @param {number[]} featuredIds - Mảng `recipe_id` ưu tiên hiển thị.
 * @param {() => Promise<Array<object>>} fallbackLoader - Hàm nạp dự phòng khi CSDL thiếu ID.
 * @param {number} [count=3] - Số món cần trả về.
 * @returns {Promise<Array<object>>}
 */
async function loadCuratedRecipes(featuredIds, fallbackLoader, count = 3) {
  const results = await Promise.allSettled(featuredIds.map(id => recipesApi.get(id)))
  const curated = results
    .filter(r => r.status === 'fulfilled' && r.value?.id)
    .map(r => r.value)

  if (curated.length >= count) {
    return curated.slice(0, count)
  }

  try {
    const fallbackItems = await fallbackLoader()
    const excludeIds = new Set(curated.map(d => d.id))
    const extra = pickFeaturedRecipes(fallbackItems, count - curated.length, excludeIds)
    return [...curated, ...extra].slice(0, count)
  } catch {
    return curated
  }
}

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

  // Bổ sung nếu danh sách ưu tiên chưa đủ số lượng yêu cầu (vẫn tôn trọng `excludeIds`)
  if (picked.length < count) {
    for (const dish of ordered) {
      if (picked.length >= count) break
      if (!excludeIds.has(dish.id) && !picked.some(item => item.id === dish.id)) {
        picked.push(dish)
      }
    }
  }

  return picked
}

export default function LandingPage() {
  const { openAuth } = useAuth()
  const { catalogDishes, totalRecipesCount } = useApp()

  const rootRef = useRef(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [heroSlide, setHeroSlide] = useState({ index: 0, tick: 0 })
  const [previewTab, setPreviewTab] = useState('main')
  const [previewByTopic, setPreviewByTopic] = useState({})
  const [showcasePool, setShowcasePool] = useState([])
  // Món ăn đang xem nhanh công thức ngay trên LandingPage (tránh bật màn hình đăng nhập ngoài ý muốn)
  const [previewingDish, setPreviewingDish] = useState(null)
  // Trạng thái cuộn phục vụ thanh tiến trình đầu trang, bóng Header và đánh dấu mục đang xem
  const [headerScrolled, setHeaderScrolled] = useState(false)
  const [scrollProgress, setScrollProgress] = useState(0)
  const [activeNavSection, setActiveNavSection] = useState('')
  // Số đếm tăng dần mượt mà cho thẻ thống kê "2.500+ Món ăn đa dạng" khi cuộn tới mục Kho món ăn
  const [animatedStatCount, setAnimatedStatCount] = useState(null)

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

  // Giá trị số mục tiêu (tối thiểu 2.500) phục vụ cả hiển thị chuẩn lẫn hiệu ứng đếm tăng dần
  const targetTotalCount = useMemo(() => {
    const count = totalRecipesCount > 0 ? totalRecipesCount : catalogDishes.length
    return count > 2500 ? count : 2500
  }, [totalRecipesCount, catalogDishes.length])

  const displayTotal = useMemo(
    () => (animatedStatCount !== null ? animatedStatCount : targetTotalCount).toLocaleString('vi-VN'),
    [animatedStatCount, targetTotalCount]
  )

  // 1. Theo dõi tiến trình cuộn trang (rAF) để vẽ thanh tiến trình mảnh dưới Header & nâng bóng Header
  useEffect(() => {
    let rafId = 0
    const updateScroll = () => {
      rafId = 0
      const scrollY = window.scrollY || window.pageYOffset || 0
      setHeaderScrolled(scrollY > 24)
      const docEl = document.documentElement
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight)
      setScrollProgress(Math.max(0, Math.min(1, scrollY / maxScroll)))
    }
    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll)
    }
    updateScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  // 2. Kích hoạt hiệu ứng xuất hiện mượt theo lượt (`[data-lp-reveal]`) + đánh dấu mục đang xem trên thanh điều hướng
  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined

    const revealEls = Array.from(root.querySelectorAll('[data-lp-reveal]'))
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      revealEls.forEach(el => el.classList.add('is-revealed'))
      return undefined
    }

    const revealObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed')
            revealObserver.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    )
    revealEls.forEach(el => revealObserver.observe(el))

    // Quan sát 5 phân vùng chính để làm nổi bật liên kết điều hướng tương ứng trên Header
    const sectionIds = ['features', 'solutions', 'how-it-works', 'preview', 'catalog']
    const sections = sectionIds.map(id => document.getElementById(id)).filter(Boolean)
    const navObserver = new IntersectionObserver(
      entries => {
        const visible = entries
          .filter(e => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)
        if (visible[0]?.target?.id) {
          setActiveNavSection(visible[0].target.id)
        } else if ((window.scrollY || 0) < 220) {
          setActiveNavSection('')
        }
      },
      { threshold: [0.22, 0.45, 0.65], rootMargin: '-84px 0px -30% 0px' }
    )
    sections.forEach(sec => navObserver.observe(sec))

    return () => {
      revealObserver.disconnect()
      navObserver.disconnect()
    }
  }, [])

  // 3. Hiệu ứng đếm tăng dần mượt mà cho con số "2.500+" khi người dùng cuộn tới phân vùng Kho món ăn
  useEffect(() => {
    const catalogEl = document.getElementById('catalog')
    if (!catalogEl) return undefined
    if (
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      return undefined
    }

    let rafId = 0
    let started = false
    const observer = new IntersectionObserver(
      entries => {
        if (started || !entries.some(e => e.isIntersecting)) return
        started = true
        observer.disconnect()

        const duration = 1050
        const startAt = performance.now()
        const startVal = Math.max(0, Math.round(targetTotalCount * 0.2))
        const tick = now => {
          const progress = Math.min(1, (now - startAt) / duration)
          const eased = 1 - Math.pow(1 - progress, 3)
          setAnimatedStatCount(Math.round(startVal + (targetTotalCount - startVal) * eased))
          if (progress < 1) {
            rafId = window.requestAnimationFrame(tick)
          }
        }
        rafId = window.requestAnimationFrame(tick)
      },
      { threshold: 0.25 }
    )
    observer.observe(catalogEl)

    return () => {
      observer.disconnect()
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [targetTotalCount])

  const activeTopic = useMemo(
    () => PREVIEW_TOPICS.find(t => t.key === previewTab) || PREVIEW_TOPICS[0],
    [previewTab]
  )

  // Nạp món tuyển chọn sắc nét từ CSDL cho tab đang mở (có cache theo tab + tự fallback nếu thiếu ID)
  useEffect(() => {
    if (previewByTopic[activeTopic.key]) return undefined

    let active = true
    loadCuratedRecipes(
      activeTopic.featuredIds,
      async () => {
        const { items } = await recipesApi.list({
          dish_type_id: activeTopic.dishTypeId,
          page: 1,
          limit: 12,
        })
        return items
      },
      3
    )
      .then(picked => {
        if (!active) return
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

  // Nạp 3 món tuyển chọn đặc sắc cho lưới Bento "2.500+ Món ăn đa dạng" (tự fallback sang danh sách CSDL nếu thiếu)
  useEffect(() => {
    let active = true
    loadCuratedRecipes(
      SHOWCASE_FEATURED_IDS,
      async () => {
        const { items } = await recipesApi.list({ page: 1, limit: 24 })
        return items
      },
      3
    )
      .then(items => {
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
    // Chưa nạp xong: trả mảng rỗng để hiển thị khung skeleton mượt, tránh nhấp nháy món mặc định cũ
    if (cached === undefined) return []
    if (Array.isArray(cached) && cached.length > 0) return cached
    const localPool = catalogDishes.filter(
      d => Number(d.dish_type_id ?? d.dishTypeId) === activeTopic.dishTypeId
    )
    return pickFeaturedRecipes(localPool.length > 0 ? localPool : catalogDishes, 3)
  }, [activeTopic, previewByTopic, catalogDishes])

  const showcaseRecipes = useMemo(() => {
    if (showcasePool.length >= 3) return showcasePool.slice(0, 3)
    const usedInPreview = new Set(previewRecipes.map(d => d.id))
    const fallbackPicked = pickFeaturedRecipes(catalogDishes, 3, usedInPreview)
    return fallbackPicked.length === 3 ? fallbackPicked : pickFeaturedRecipes(catalogDishes, 3)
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
    <div ref={rootRef} className="lp-root">
      {/* 1. Sticky Navigation Header kèm thanh tiến trình cuộn & đánh dấu mục đang xem */}
      <header className={`lp-header ${headerScrolled ? 'is-scrolled' : ''}`}>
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
            <a
              href="#features"
              className={activeNavSection === 'features' ? 'is-active' : ''}
              onClick={e => handleScrollToSection(e, 'features')}
            >
              Tính năng
            </a>
            <a
              href="#solutions"
              className={activeNavSection === 'solutions' ? 'is-active' : ''}
              onClick={e => handleScrollToSection(e, 'solutions')}
            >
              Giải pháp
            </a>
            <a
              href="#how-it-works"
              className={activeNavSection === 'how-it-works' ? 'is-active' : ''}
              onClick={e => handleScrollToSection(e, 'how-it-works')}
            >
              Cách hoạt động
            </a>
            <a
              href="#preview"
              className={activeNavSection === 'preview' ? 'is-active' : ''}
              onClick={e => handleScrollToSection(e, 'preview')}
            >
              Gợi ý món
            </a>
            <a
              href="#catalog"
              className={activeNavSection === 'catalog' ? 'is-active' : ''}
              onClick={e => handleScrollToSection(e, 'catalog')}
            >
              Kho món ăn
            </a>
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
        {/* Thanh tiến trình cuộn trang mượt bằng transform scaleX (GPU-only) */}
        <div
          className="lp-scroll-progress"
          aria-hidden="true"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
      </header>

      <main>
        {/* 2. Hero Section — Full-Bleed tràn viền 100% giống băng CTA cuối trang */}
        <section className="lp-hero">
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
                    loading="eager"
                  />
                )
              })}
              <div
                className="lp-hero-scrim"
                data-tone={HERO_SLIDES[heroSlide.index]?.scrimTone || 'dark-wood'}
                aria-hidden="true"
              />
            </div>

            <div className="lp-container lp-hero-inner">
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
        </section>

        {/* 3. Value Highlights — ĐIỂM SÁNG DAILYMEAL (Lưới Bento 2×2 pastel) */}
        <HighlightsShowcaseSection />

        {/* 4. Target Audience — Giải pháp cho mọi bữa ăn trong gia đình */}
        <section id="solutions" className="lp-section lp-section-tint">
          <div className="lp-container lp-audience-grid">
            <div className="lp-audience-copy" data-lp-reveal="left">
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
                <li data-lp-reveal="up" style={{ '--lp-delay': '80ms' }}>
                  <span className="lp-audience-hl-ico" aria-hidden="true">
                    <AudienceHomemakerEmblem size={26} />
                  </span>
                  <div className="lp-audience-hl-text">
                    <strong>Người nội trợ bận rộn</strong>
                    <span>Cần đổi vị mỗi ngày cho bữa cơm gia đình</span>
                  </div>
                </li>
                <li data-lp-reveal="up" style={{ '--lp-delay': '170ms' }}>
                  <span className="lp-audience-hl-ico" aria-hidden="true">
                    <AudienceStudentEmblem size={26} />
                  </span>
                  <div className="lp-audience-hl-text">
                    <strong>Sinh viên, người mới tập nấu</strong>
                    <span>Cần công thức định lượng rõ từng bước</span>
                  </div>
                </li>
                <li data-lp-reveal="up" style={{ '--lp-delay': '260ms' }}>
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

            {/* Bộ 3 khung ảnh đời sống toàn phần xuất hiện nối tiếp theo nhịp cuộn */}
            <div className="lp-audience-cards">
              {AUDIENCE_CARDS.map(({ id, img, alt }, idx) => (
                <figure
                  key={id}
                  className="lp-audience-card"
                  data-lp-reveal="up"
                  style={{ '--lp-delay': `${idx * 110}ms` }}
                >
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
            <div
              className="lp-preview-shell"
              aria-label="Bản xem trước tương tác kho món ăn DailyMeal"
              data-lp-reveal="left"
            >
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

              <div key={activeTopic.key} className="lp-preview-cards lp-preview-cards--animated">
                {previewRecipes.length > 0
                  ? previewRecipes.map((dish, idx) => (
                      <button
                        key={dish.id}
                        type="button"
                        className="lp-preview-dish"
                        style={{ '--lp-card-idx': idx }}
                        onClick={() => setPreviewingDish(dish)}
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
                  : [0, 1, 2].map(idx => (
                      <div key={idx} className="lp-preview-dish lp-preview-skeleton" aria-hidden="true">
                        <div className="lp-preview-dish-img" />
                        <div className="lp-preview-dish-body">
                          <div className="lp-skel-line" />
                          <div className="lp-skel-line is-short" />
                        </div>
                      </div>
                    ))}
              </div>
            </div>

            <div className="lp-preview-copy" data-lp-reveal="right">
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
                <div className="lp-feature-point" data-lp-reveal="up" style={{ '--lp-delay': '80ms' }}>
                  <div className="lp-feature-point-ico" aria-hidden="true">
                    <FeatureRecipeBookEmblem size={26} />
                  </div>
                  <div>
                    <strong>Thực đơn phong phú, dễ nấu tại nhà</strong>
                    <span>Định lượng nguyên liệu rõ ràng và hướng dẫn từng bước trực quan.</span>
                  </div>
                </div>
                <div className="lp-feature-point" data-lp-reveal="up" style={{ '--lp-delay': '170ms' }}>
                  <div className="lp-feature-point-ico" aria-hidden="true">
                    <FeatureNutritionShieldEmblem size={26} />
                  </div>
                  <div>
                    <strong>Cân bằng dinh dưỡng (mặn – canh – rau)</strong>
                    <span>Cảnh báo tự động với các nguyên liệu dị ứng của thành viên gia đình.</span>
                  </div>
                </div>
                <div className="lp-feature-point" data-lp-reveal="up" style={{ '--lp-delay': '260ms' }}>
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
            <div data-lp-reveal="left">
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
              {showcaseRecipes.map((dish, idx) => (
                <button
                  key={`showcase-slot-${idx}`}
                  type="button"
                  className="lp-bento-dish"
                  data-lp-reveal="scale"
                  style={{ '--lp-delay': `${idx * 90}ms` }}
                  aria-label={`Xem công thức ${dish.name}`}
                  onClick={() => setPreviewingDish(dish)}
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

              <div className="lp-bento-stat" data-lp-reveal="scale" style={{ '--lp-delay': '270ms' }}>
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

      </main>

      {/* 8. Khối kết trang hợp nhất: 1 ảnh nền đá phiến tối liền khối bao trùm cả CTA + Footer, không đường cắt ngăn cách */}
      <div className="lp-closing-band">
        <div className="lp-closing-media" aria-hidden="true">
          <img
            src={closingFeastImg}
            alt=""
            className="lp-closing-bg-img"
            loading="lazy"
          />
          <div className="lp-closing-scrim" />
        </div>

        <section className="lp-cta-banner" aria-label="Bắt đầu sử dụng DailyMeal">
          <div className="lp-container lp-cta-inner">
              <div className="lp-cta-content" data-lp-reveal="up">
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

          {/* Footer hợp nhất cùng nền tối & chữ trắng sắc nét */}
          <footer className="lp-footer">
            <div className="lp-container">
              <div className="lp-footer-grid">
                <div>
                  <div className="lp-footer-brand">
                    <BrandLogo size="header" theme="dark" />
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

      {/* Hộp thoại xem nhanh công thức khi khách bấm vào ảnh món ăn trên trang giới thiệu */}
      <RecipeQuickViewModal
        recipeId={previewingDish?.id || null}
        initialDish={previewingDish}
        guestMode
        onClose={() => setPreviewingDish(null)}
        onStartCook={() => handleOpenAuth('register')}
      />
    </div>
  )
}
