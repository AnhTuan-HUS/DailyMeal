/**
 * @file components/landing/HighlightsShowcaseSection.jsx
 * @description Khu vực "ĐIỂM SÁNG DAILYMEAL" (4 thẻ Bento pastel 2×2 trên Landing Page):
 *   1. Lên thực đơn nhanh chóng (mâm cơm mẹt tre tách nền)
 *   2. Cân bằng dinh dưỡng gia đình (biểu đồ tròn SVG Đạm · Xơ · Tinh bột)
 *   3. Tùy chỉnh món ăn linh hoạt (mô phỏng thẻ đổi món tức thì)
 *   4. Làm mới thực đơn mỗi ngày (dải thực đơn 7 ngày T2–CN có thể chọn xem)
 * Mỗi thẻ hỗ trợ hiệu ứng nổi và phóng nhẹ khi người dùng di chuột vào.
 */
import { useEffect, useState } from 'react'
import { ArrowLeftRight, RefreshCw } from 'lucide-react'
import bambooTrayImg from '@/assets/landing-bamboo-tray.png'
import dishThitKhoImg from '@/assets/landing-dish-thit-kho.jpg'
import dishCanhChuaImg from '@/assets/landing-dish-canh-chua.jpg'
import dishRauMuongImg from '@/assets/landing-dish-rau-muong.jpg'
import dishSuonXaoImg from '@/assets/landing-dish-suon-xao.jpg'
import dishCanhCuaImg from '@/assets/landing-hero-slide-3-canh-cua.jpg'
import dishPhoBoImg from '@/assets/landing-hero-slide-4-pho-bo.jpg'

/** Dữ liệu 3 hàng minh họa tính năng đổi món nhanh trong thẻ "Tùy chỉnh món ăn linh hoạt". */
const SWAP_PREVIEW_ROWS = [
  {
    category: 'Món mặn',
    currentDish: 'Thịt kho tộ',
    thumb: dishThitKhoImg,
    alternatives: [
      { name: 'Cá lóc kho tộ', dotColor: '#c26a2d' },
      { name: 'Sườn xào chua ngọt', dotColor: '#d94f3d' },
    ],
  },
  {
    category: 'Món canh',
    currentDish: 'Canh chua tôm',
    thumb: dishCanhChuaImg,
    alternatives: [
      { name: 'Canh cải thịt bằm', dotColor: '#3f9659' },
    ],
  },
  {
    category: 'Món rau',
    currentDish: 'Rau muống xào',
    thumb: dishRauMuongImg,
    alternatives: [
      { name: 'Rau muống xào', dotColor: '#2f8a4b' },
      { name: 'Đậu bắp luộc', dotColor: '#5da644' },
    ],
  },
]

/** Bộ 7 món đại diện cho 7 ngày trong tuần ở thẻ "Làm mới thực đơn mỗi ngày". */
const WEEKLY_MENU_PREVIEW = [
  { day: 'T2', name: 'Thịt kho tộ', img: dishThitKhoImg, isTray: false },
  { day: 'T3', name: 'Sườn xào chua ngọt', img: dishSuonXaoImg, isTray: false },
  { day: 'T4', name: 'Canh chua tôm', img: dishCanhChuaImg, isTray: false },
  { day: 'T5', name: 'Phở bò truyền thống', img: dishPhoBoImg, isTray: false },
  { day: 'T6', name: 'Mâm cơm canh cua', img: dishCanhCuaImg, isTray: false },
  { day: 'T7', name: 'Rau muống xào tỏi', img: dishRauMuongImg, isTray: false },
  { day: 'CN', name: 'Mâm cơm gia đình cuối tuần', img: bambooTrayImg, isTray: true },
]

/**
 * Biểu đồ vòng tròn dinh dưỡng SVG (Chất đạm · Chất xơ · Tinh bột) sắc nét mọi độ phân giải.
 *
 * @returns {JSX.Element} Biểu đồ donut kèm nhãn chỉ dẫn 3 nhóm chất.
 */
function NutritionDonutChart() {
  return (
    <div className="lp-donut-wrap" aria-hidden="true">
      <svg
        className="lp-donut-svg"
        viewBox="0 0 264 180"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Ba cung tròn tách rãnh đều 4px (chu vi C ≈ 351.9): Tinh bột (cam), Chất đạm (xanh dương), Chất xơ (xanh lá) */}
        <circle
          cx="132"
          cy="90"
          r="56"
          stroke="#f59224"
          strokeWidth="22"
          strokeDasharray="166 186"
          strokeDashoffset="-184"
          transform="rotate(-90 132 90)"
        />
        <circle
          cx="132"
          cy="90"
          r="56"
          stroke="#3b82f6"
          strokeWidth="22"
          strokeDasharray="84 268"
          strokeDashoffset="-2"
          transform="rotate(-90 132 90)"
        />
        <circle
          cx="132"
          cy="90"
          r="56"
          stroke="#35a853"
          strokeWidth="22"
          strokeDasharray="90 262"
          strokeDashoffset="-90"
          transform="rotate(-90 132 90)"
        />

        {/* Đường dẫn chỉ nhãn nhóm chất */}
        <path d="M64 90H51" stroke="#f59224" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M180 46L194 34H202" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M180 134L194 146H202" stroke="#35a853" strokeWidth="1.5" strokeLinecap="round" />

        {/* Văn bản tâm biểu đồ */}
        <text
          x="132"
          y="86"
          textAnchor="middle"
          fill="#14232d"
          fontSize="14.5"
          fontWeight="700"
          fontFamily="var(--font-sans)"
        >
          Cân bằng
        </text>
        <text
          x="132"
          y="104"
          textAnchor="middle"
          fill="#55665c"
          fontSize="10.5"
          fontWeight="500"
          fontFamily="var(--font-sans)"
        >
          Đủ nhóm chất
        </text>

        {/* Nhãn 3 nhóm dinh dưỡng */}
        <text
          x="45"
          y="94"
          textAnchor="end"
          fill="#2d3c34"
          fontSize="11.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
        >
          Tinh bột
        </text>
        <text
          x="206"
          y="38"
          textAnchor="start"
          fill="#2d3c34"
          fontSize="11.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
        >
          Chất đạm
        </text>
        <text
          x="206"
          y="150"
          textAnchor="start"
          fill="#2d3c34"
          fontSize="11.5"
          fontWeight="600"
          fontFamily="var(--font-sans)"
        >
          Chất xơ
        </text>
      </svg>
    </div>
  )
}

/**
 * Hiển thị mục "ĐIỂM SÁNG DAILYMEAL" gồm tiêu đề gạch nhấn cong xanh và lưới 4 thẻ Bento pastel.
 *
 * @returns {JSX.Element} Section điểm nổi bật trên Landing Page.
 */
export default function HighlightsShowcaseSection() {
  const [activeDay, setActiveDay] = useState('T2')
  const [isWeeklyPaused, setIsWeeklyPaused] = useState(false)

  // Tự động luân chuyển nổi bật qua 7 ngày T2–CN để dải thực đơn tuần sinh động; dừng ngay khi người dùng rê chuột/chọn
  useEffect(() => {
    if (isWeeklyPaused) return undefined
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined
    const timer = window.setInterval(() => {
      setActiveDay(prev => {
        const idx = WEEKLY_MENU_PREVIEW.findIndex(item => item.day === prev)
        return WEEKLY_MENU_PREVIEW[(idx + 1) % WEEKLY_MENU_PREVIEW.length].day
      })
    }, 2600)
    return () => window.clearInterval(timer)
  }, [isWeeklyPaused])

  return (
    <section id="features" className="lp-section lp-highlights-section">
      <div className="lp-container">
        <div className="lp-section-head lp-section-head--editorial" data-lp-reveal="up">
          <h2 className="lp-editorial-title lp-editorial-title--upper">
            ĐIỂM SÁNG{' '}
            <span className="lp-title-accent">
              DAILYMEAL
              <svg
                className="lp-title-curve"
                viewBox="0 0 220 14"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M3 10.5C64 2.5 156 2.5 217 9.5"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h2>
          <p className="lp-editorial-sub">Chốt nhanh • Chợ gọn • Nấu nhàn</p>
        </div>

        {/* Lưới Bento 2×2 xuất hiện nối tiếp theo nhịp cuộn, tự nổi & tương tác sinh động */}
        <div className="lp-highlights-bento">
          {/* Thẻ 1: Lên thực đơn nhanh chóng */}
          <article className="lp-bento-card lp-bento-card--split" data-lp-reveal="up" style={{ '--lp-delay': '60ms' }}>
            <div className="lp-bento-card-copy">
              <h3>Lên thực đơn nhanh chóng</h3>
              <p>Gợi ý ngay mâm cơm chuẩn vị, tạm biệt nỗi lo hôm nay ăn gì.</p>
            </div>
            <div className="lp-bento-tray-visual" aria-hidden="true">
              <img src={bambooTrayImg} alt="" loading="lazy" />
            </div>
          </article>

          {/* Thẻ 2: Cân bằng dinh dưỡng gia đình */}
          <article className="lp-bento-card lp-bento-card--split" data-lp-reveal="up" style={{ '--lp-delay': '140ms' }}>
            <div className="lp-bento-card-copy">
              <h3>Cân bằng dinh dưỡng gia đình</h3>
              <p>Kết hợp hài hòa đạm – rau – xơ cho bữa cơm luôn đủ chất.</p>
            </div>
            <NutritionDonutChart />
          </article>

          {/* Thẻ 3: Tùy chỉnh món ăn linh hoạt */}
          <article className="lp-bento-card lp-bento-card--split lp-bento-card--swap" data-lp-reveal="up" style={{ '--lp-delay': '220ms' }}>
            <div className="lp-bento-card-copy">
              <h3>Tùy chỉnh món ăn linh hoạt</h3>
              <p>Đổi món tức thì theo sở thích mà vẫn cân đối cả bữa ăn.</p>
            </div>

            <div className="lp-swap-widget" aria-hidden="true">
              {SWAP_PREVIEW_ROWS.map(row => (
                <div key={row.category} className="lp-swap-row">
                  <div className="lp-swap-current">
                    <img src={row.thumb} alt="" className="lp-swap-thumb" loading="lazy" />
                    <div className="lp-swap-meta">
                      <span className="lp-swap-cat">{row.category}</span>
                      <strong>{row.currentDish}</strong>
                      <span className="lp-swap-tag">
                        <RefreshCw size={9} strokeWidth={2.3} />
                        Đổi món
                      </span>
                    </div>
                  </div>
                  <ArrowLeftRight size={13} strokeWidth={2} className="lp-swap-ico" />
                  <div className="lp-swap-alts">
                    {row.alternatives.map(alt => (
                      <span key={alt.name} className="lp-swap-pill">
                        <i className="lp-swap-dot" style={{ background: alt.dotColor }} />
                        {alt.name}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </article>

          {/* Thẻ 4: Làm mới thực đơn mỗi ngày */}
          <article
            className="lp-bento-card lp-bento-card--weekly"
            data-lp-reveal="up"
            style={{ '--lp-delay': '300ms' }}
            onMouseEnter={() => setIsWeeklyPaused(true)}
            onMouseLeave={() => setIsWeeklyPaused(false)}
          >
            <div className="lp-bento-card-copy">
              <h3>Làm mới thực đơn mỗi ngày</h3>
              <p>Thực đơn 7 ngày phong phú, giúp cơm nhà luôn mới mẻ, hấp dẫn.</p>
            </div>

            <div className="lp-weekly-strip" role="list" aria-label="Minh họa thực đơn 7 ngày">
              {WEEKLY_MENU_PREVIEW.map(item => {
                const isSelected = activeDay === item.day
                return (
                  <button
                    key={item.day}
                    type="button"
                    role="listitem"
                    className={`lp-weekly-day ${isSelected ? 'is-active' : ''}`}
                    aria-label={`${item.day}: ${item.name}`}
                    aria-pressed={isSelected}
                    onMouseEnter={() => setActiveDay(item.day)}
                    onClick={() => setActiveDay(item.day)}
                  >
                    <span className="lp-weekly-day-label">{item.day}</span>
                    <span className="lp-weekly-dish-ring">
                      <img
                        src={item.img}
                        alt=""
                        className={item.isTray ? 'is-tray' : ''}
                        loading="lazy"
                      />
                    </span>
                  </button>
                )
              })}
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}
