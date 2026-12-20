/**
 * @file pages/LandingPage.jsx
 * @description Trang giới thiệu DailyMeal ("Hôm nay ăn gì?") dành cho khách chưa đăng nhập.
 * Bố cục phân vùng xen kẽ sáng – dịu mắt gồm: Hero Banner, 4 tiêu chí nổi bật, Đối tượng phù hợp,
 * Quy trình 4 bước, Bản xem trước gợi ý món trực tiếp từ CSDL, Kho công thức Bento và CTA đăng ký.
 */
import { Fragment, useEffect, useMemo, useState } from 'react'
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
import {
  AudienceHomemakerEmblem,
  AudienceOfficeEmblem,
  AudienceStudentEmblem,
  BalancedNutritionEmblem,
  FastMenuEmblem,
  FeatureNutritionShieldEmblem,
  FeatureRecipeBookEmblem,
  FeatureSmartCartEmblem,
  FlexibleSwapEmblem,
  FreshWeeklyMenuEmblem,
  StepConfirmMealEmblem,
  StepMealTrayEmblem,
  StepOpenAppEmblem,
  StepSwapDishEmblem,
} from '@/components/landing/FeatureEmblems'
import dishFallback from '@/assets/dish-fallback.svg'
import heroMealImg from '@/assets/landing-hero-meal.jpg'
import heroSlide2Img from '@/assets/landing-hero-slide-2.jpg'
import heroSlide3Img from '@/assets/landing-hero-slide-3.jpg'
import heroSlide4Img from '@/assets/landing-hero-slide-4.jpg'
import heroSlide5Img from '@/assets/landing-hero-slide-5.jpg'
import ctaFeastImg from '@/assets/landing-cta-feast.jpg'
import audienceHomemakerImg from '@/assets/audience-homemaker.jpg'
import audienceStudentImg from '@/assets/audience-student.jpg'
import audienceOfficeImg from '@/assets/audience-office.jpg'

const CURRENT_YEAR = new Date().getFullYear()
const HERO_AUTOPLAY_MS = 5000

const HERO_SLIDES = [
  {
    src: heroMealImg,
    alt: 'Mâm cơm gia đình Việt gồm thịt kho trứng, canh chua cá và rau xào tỏi',
    label: 'Mâm cơm gia đình Việt',
    position: 'center 54%',
  },
  {
    src: heroSlide2Img,
    alt: 'Mỳ Ý sốt cà chua kem thảo mộc béo ngậy chuẩn vị nhà nấu',
    label: 'Mỳ Ý sốt cà chua kem',
    position: 'right center',
  },
  {
    src: heroSlide3Img,
    alt: 'Bữa ăn cân bằng dinh dưỡng gồm ức gà nướng, hạt diêm mạch, khoai lang, bơ và súp rau củ',
    label: 'Bữa ăn cân bằng dinh dưỡng',
    position: 'right center',
  },
  {
    src: heroSlide4Img,
    alt: 'Tô cơm ức gà nướng mật ong ăn kèm ớt chuông xào, rau xanh và sốt kem thảo mộc',
    label: 'Gà nướng sốt kem thảo mộc',
    position: 'right center',
  },
  {
    src: heroSlide5Img,
    alt: 'Ức gà áp chảo thảo mộc dùng kèm khoai tây nghiền, măng tây và cà rốt nướng',
    label: 'Ức gà áp chảo măng tây',
    position: 'right center',
  },
]

const HIGHLIGHTS = [
  {
    Emblem: FastMenuEmblem,
    title: 'Lên thực đơn nhanh chóng',
    desc: 'Không còn mất thời gian suy nghĩ hôm nay ăn gì. DailyMeal giúp bạn dễ dàng lựa chọn những món ăn phù hợp cho bữa cơm gia đình.',
  },
  {
    Emblem: FlexibleSwapEmblem,
    title: 'Tùy chỉnh món ăn linh hoạt',
    desc: 'Dễ dàng thay đổi món theo sở thích mà vẫn đảm bảo sự cân đối cho cả bữa ăn.',
  },
  {
    Emblem: BalancedNutritionEmblem,
    title: 'Cân bằng dinh dưỡng gia đình',
    desc: 'Kết hợp hài hòa các món ăn, mang đến những bữa cơm đa dạng và cân bằng dinh dưỡng.',
  },
  {
    Emblem: FreshWeeklyMenuEmblem,
    title: 'Làm mới thực đơn mỗi ngày',
    desc: 'Khám phá thực đơn 7 ngày với nhiều món ăn phong phú, giúp bữa cơm gia đình luôn mới mẻ và hấp dẫn.',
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

const STEPS = [
  {
    stepNo: '01',
    Emblem: StepOpenAppEmblem,
    title: 'Mở ứng dụng',
    desc: 'Chọn khẩu vị, số thành viên và nguyên liệu cần tránh.',
  },
  {
    stepNo: '02',
    Emblem: StepMealTrayEmblem,
    title: 'Nhận mâm cơm gợi ý',
    desc: 'Gợi ý ngay mâm cơm đủ món mặn, canh và rau cân bằng dinh dưỡng.',
  },
  {
    stepNo: '03',
    Emblem: StepSwapDishEmblem,
    title: 'Đổi món nếu cần',
    desc: 'Linh hoạt thay đổi tối đa 3 lần theo nguyên liệu sẵn có chỉ với một chạm.',
  },
  {
    stepNo: '04',
    Emblem: StepConfirmMealEmblem,
    title: 'Chốt mâm',
    desc: 'Xác nhận thực đơn, tự động gom giỏ đi chợ theo quầy và bắt đầu nấu ăn.',
  },
]

/**
 * Các chủ đề thực tế trong CSDL (`dish_type_id` 1..4).
 * Mỗi chủ đề gồm đúng 3 `recipe_id` thật lấy trực tiếp từ PostgreSQL,
 * đại diện các nguyên liệu/nhóm món khác nhau (không trùng lặp).
 */
const PREVIEW_TOPICS = [
  { key: 'main',   label: 'Món mặn',         ids: [15, 925, 1366] },
  { key: 'soup',   label: 'Món canh',        ids: [47, 99, 76] },
  { key: 'side',   label: 'Món rau & phụ',   ids: [618, 1832, 2197] },
  { key: 'staple', label: 'Cơm / Bún / Phở', ids: [980, 982, 984] },
]

/** 3 món tiêu biểu từ CSDL cho lưới Bento Kho công thức (ảnh sáng, sắc nét, đa dạng nguyên liệu, không trùng PREVIEW_TOPICS). */
const SHOWCASE_IDS = [926, 2210, 696]

export default function LandingPage() {
  const { openAuth } = useAuth()
  const { catalogDishes, dishCache, totalRecipesCount } = useApp()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [heroSlide, setHeroSlide] = useState({ index: 0, tick: 0 })
  const [previewTab, setPreviewTab] = useState('main')
  const [dbRecipesById, setDbRecipesById] = useState({})

  // Tự động luân chuyển 5 ảnh món ăn sau mỗi 5 giây; khi người dùng chọn chấm bất kỳ,
  // đồng hồ 5 giây được khởi động lại và tiếp tục chuyển sang món kế tiếp.
  useEffect(() => {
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

  const displayTotal = useMemo(() => {
    const count = totalRecipesCount > 0 ? totalRecipesCount : catalogDishes.length
    return count > 0 ? count.toLocaleString('vi-VN') : '2.400'
  }, [totalRecipesCount, catalogDishes.length])

  const activeTopic = useMemo(
    () => PREVIEW_TOPICS.find(t => t.key === previewTab) || PREVIEW_TOPICS[0],
    [previewTab]
  )

  // Tải trực tiếp đúng các recipe_id đại diện từ API CSDL cho chủ đề đang chọn và khu Kho công thức
  useEffect(() => {
    const neededIds = Array.from(new Set([...activeTopic.ids, ...SHOWCASE_IDS])).filter(
      id => !dbRecipesById[id] && !dishCache[id]
    )
    if (neededIds.length === 0) return

    let active = true
    Promise.allSettled(neededIds.map(id => recipesApi.get(id))).then(results => {
      if (!active) return
      const fetched = {}
      results.forEach(res => {
        if (res.status === 'fulfilled' && res.value?.id) {
          fetched[res.value.id] = res.value
        }
      })
      if (Object.keys(fetched).length > 0) {
        setDbRecipesById(prev => ({ ...prev, ...fetched }))
      }
    })
    return () => {
      active = false
    }
  }, [activeTopic, dbRecipesById, dishCache])

  const previewRecipes = useMemo(
    () => activeTopic.ids.map(id => dbRecipesById[id] || dishCache[id]).filter(Boolean),
    [activeTopic, dbRecipesById, dishCache]
  )

  const showcaseRecipes = useMemo(() => {
    const curated = SHOWCASE_IDS.map(id => dbRecipesById[id] || dishCache[id]).filter(Boolean)
    if (curated.length === 3) return curated
    const withImage = catalogDishes.filter(d => d.img && !String(d.img).includes('dish-fallback'))
    return (withImage.length >= 3 ? withImage : catalogDishes).slice(0, 3)
  }, [dbRecipesById, dishCache, catalogDishes])

  function handleOpenAuth(mode) {
    setMobileMenuOpen(false)
    openAuth(mode)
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
            <a href="#features">Tính năng</a>
            <a href="#how-it-works">Cách hoạt động</a>
            <a href="#preview">Gợi ý món</a>
            <a href="#catalog">Kho món ăn</a>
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
            <a href="#features" onClick={() => setMobileMenuOpen(false)}>Tính năng</a>
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>Cách hoạt động</a>
            <a href="#preview" onClick={() => setMobileMenuOpen(false)}>Gợi ý món</a>
            <a href="#catalog" onClick={() => setMobileMenuOpen(false)}>Kho món ăn</a>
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
                <div className="lp-hero-scrim" aria-hidden="true" />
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
                  <a href="#features" className="lp-hero-btn-outline">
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

        {/* 3. Value Highlights */}
        <section id="features" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <h2>Vì sao nên chọn DailyMeal?</h2>
              <p>
                Tối giản mọi bước chuẩn bị từ khâu nghĩ món, đi chợ đến lúc đứng bếp để bữa cơm nhà
                luôn nhẹ nhàng và trọn vị.
              </p>
            </div>

            <div className="lp-highlights-grid">
              {HIGHLIGHTS.map(({ Emblem, title, desc }) => (
                <article key={title} className="lp-highlight-card">
                  <div className="lp-highlight-emblem" aria-hidden="true">
                    <Emblem size={26} />
                  </div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4. Target Audience */}
        <section className="lp-section lp-section-tint">
          <div className="lp-container lp-audience-grid">
            <div className="lp-audience-copy">
              <h2 className="lp-h2">Giải pháp cho mọi bữa ăn trong gia đình</h2>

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

        {/* 5. 4-Step Process */}
        <section id="how-it-works" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <h2>Chỉ với 4 bước đơn giản</h2>
              <p>Từ lúc mở ứng dụng tới khi chốt xong mâm cơm cả nhà chỉ mất vài chục giây.</p>
            </div>

            <div className="lp-steps-grid">
              {STEPS.map(({ stepNo, Emblem, title, desc }, idx) => (
                <Fragment key={title}>
                  <article className="lp-step-card">
                    <div className="lp-step-ico" aria-hidden="true">
                      <Emblem size={25} />
                      <span className="lp-step-num">{stepNo}</span>
                    </div>
                    <h3>{title}</h3>
                    <p>{desc}</p>
                  </article>
                  {idx < STEPS.length - 1 && (
                    <div className="lp-step-arrow" aria-hidden="true">
                      <ArrowRight size={20} strokeWidth={2} />
                    </div>
                  )}
                </Fragment>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Interactive Live Product Preview (Nền xanh dịu — tách rõ với bước 4) */}
        <section id="preview" className="lp-section lp-section-tint">
          <div className="lp-container lp-preview-grid">
            <div className="lp-preview-shell" aria-label="Bản xem trước tương tác kho món ăn DailyMeal">
              <div className="lp-preview-bar">
                <span className="lp-preview-brand">
                  <BrandLogo size="preview" />
                </span>
                <span className="lp-preview-live">{displayTotal}+ công thức trực tuyến</span>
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
              <h2 className="lp-h2">Gợi ý thông minh, phù hợp với bạn</h2>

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
              <h2 className="lp-h2">Khám phá hàng nghìn món ngon từ truyền thống đến hiện đại</h2>
              <p className="lp-lead">
                Từ mâm cơm gia đình thân quen như thịt kho, canh chua, rau xào đến các món đổi vị
                cuối tuần — tất cả đều có định lượng và hướng dẫn rõ ràng.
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
                  <div className="lp-bento-scrim">
                    <strong>{dish.name}</strong>
                    <span>{dish.time || 30} phút · {dish.servings || 3} người</span>
                  </div>
                </button>
              ))}

              <div className="lp-bento-stat">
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
              <h2>Hôm nay ăn gì? Đã có DailyMeal lo!</h2>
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
                <a href="#features">Điểm nổi bật</a>
                <a href="#how-it-works">Cách hoạt động</a>
                <a href="#preview">Gợi ý món ăn</a>
                <a href="#catalog">Kho công thức</a>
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
