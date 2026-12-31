/**
 * @file components/landing/FourStepsSection.jsx
 * @description Khu vực "Chỉ với 4 bước đơn giản" trên Landing Page:
 *   - Thanh tiến trình 4 mốc số tròn xanh (`01` — `02` — `03` — `04`) nối liền phía trên.
 *   - 4 thẻ pastel minh họa trực quan từng thao tác: Mở ứng dụng (Laptop DailyMeal),
 *     Nhận mâm cơm gợi ý (Mẹt tre 3 món), Đổi món nếu cần (Thẻ hoán đổi 2 bát món),
 *     Chốt mâm (Thẻ xác nhận & gom giỏ đi chợ tự động).
 */
import { useState } from 'react'
import { ArrowLeftRight, ArrowRight, Check, ShoppingCart } from 'lucide-react'
import emblemImg from '@/assets/dailymeal-emblem.png'
import wordmarkImg from '@/assets/dailymeal-wordmark.png'
import bambooTrayImg from '@/assets/landing-bamboo-tray.png'
import dishThitKhoImg from '@/assets/landing-dish-thit-kho.jpg'
import dishCanhChuaImg from '@/assets/landing-dish-canh-chua.jpg'

/** Cấu hình 4 bước quy trình đồng bộ nền vàng kem ấm và mô tả ngắn gọn. */
const PROCESS_STEPS = [
  {
    stepNo: '01',
    title: 'Mở ứng dụng',
    desc: 'Chọn khẩu vị, số thành viên và nguyên liệu cần tránh.',
  },
  {
    stepNo: '02',
    title: 'Nhận mâm cơm gợi ý',
    desc: 'Gợi ý ngay mâm cơm đủ món mặn, canh và rau cân bằng dinh dưỡng.',
  },
  {
    stepNo: '03',
    title: 'Đổi món nếu cần',
    desc: 'Linh hoạt thay đổi theo nguyên liệu sẵn có chỉ với một chạm.',
  },
  {
    stepNo: '04',
    title: 'Chốt mâm',
    desc: 'Xác nhận thực đơn, tự động gom giỏ đi chợ và bắt đầu nấu ăn.',
  },
]

/**
 * Hiển thị minh họa trực quan bên trên cho từng bước 01–04.
 *
 * @param {Object} props
 * @param {string} props.stepNo - Số thứ tự bước (`'01'` | `'02'` | `'03'` | `'04'`).
 * @returns {JSX.Element} Khối hình ảnh / mô phỏng UI tương ứng từng bước.
 */
function StepVisual({ stepNo }) {
  if (stepNo === '01') {
    return (
      <div className="lp-step-visual lp-step-visual--laptop" aria-hidden="true">
        <div className="lp-laptop-screen">
          <div className="lp-laptop-bar">
            <span className="lp-laptop-dots">
              <i />
              <i />
              <i />
            </span>
            <span className="lp-laptop-url">dailymeal.vn</span>
          </div>
          <div className="lp-laptop-body">
            <img src={emblemImg} alt="" className="lp-laptop-emblem" loading="lazy" />
            <img src={wordmarkImg} alt="" className="lp-laptop-wordmark" loading="lazy" />
          </div>
        </div>
        <div className="lp-laptop-base" />
      </div>
    )
  }

  if (stepNo === '02') {
    return (
      <div className="lp-step-visual lp-step-visual--tray" aria-hidden="true">
        <img src={bambooTrayImg} alt="" loading="lazy" />
      </div>
    )
  }

  if (stepNo === '03') {
    return (
      <div className="lp-step-visual lp-step-visual--swap" aria-hidden="true">
        <div className="lp-step-swap-pill">
          <span className="lp-step-dish-circle">
            <img src={dishThitKhoImg} alt="" loading="lazy" />
          </span>
          <span className="lp-step-swap-arrows">
            <ArrowLeftRight size={22} strokeWidth={2.2} />
          </span>
          <span className="lp-step-dish-circle">
            <img src={dishCanhChuaImg} alt="" loading="lazy" />
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="lp-step-visual lp-step-visual--confirm" aria-hidden="true">
      <span className="lp-confirm-badge">
        <Check size={12} strokeWidth={2.8} />
        ĐÃ CHỐT MÂM
      </span>

      <div className="lp-confirm-card">
        <div className="lp-confirm-head">
          <img src={bambooTrayImg} alt="" className="lp-confirm-thumb" loading="lazy" />
          <div className="lp-confirm-meta">
            <strong>Mâm cơm 3 món</strong>
            <span>Sẵn sàng nấu</span>
          </div>
        </div>
        <div className="lp-confirm-cart">
          <span>
            <ShoppingCart size={10} strokeWidth={2.3} />
            Thịt cá
          </span>
          <i>•</i>
          <span>
            <ShoppingCart size={10} strokeWidth={2.3} />
            Rau củ
          </span>
          <i>•</i>
          <span>
            <ShoppingCart size={10} strokeWidth={2.3} />
            Gia vị
          </span>
        </div>
      </div>

      <span className="lp-confirm-cta">
        Bắt đầu nấu ăn
        <ArrowRight size={11} strokeWidth={2.4} />
      </span>
    </div>
  )
}

/**
 * Hiển thị khu vực quy trình "Chỉ với 4 bước đơn giản" với dải mốc số xanh nối liền
 * và 4 thẻ pastel trực quan đồng bộ hệ thiết kế Landing Page.
 *
 * @returns {JSX.Element} Section quy trình 4 bước.
 */
export default function FourStepsSection() {
  const [hoveredStep, setHoveredStep] = useState(null)

  return (
    <section id="how-it-works" className="lp-section lp-steps-section">
      <div className="lp-container">
        <div className="lp-section-head lp-section-head--editorial" data-lp-reveal="up">
          <h2 className="lp-editorial-title">
            Chỉ với{' '}
            <span className="lp-title-accent">
              4 bước đơn giản
              <svg
                className="lp-title-curve"
                viewBox="0 0 260 14"
                fill="none"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M4 10.5C78 2.5 184 2.5 256 9.5"
                  stroke="currentColor"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h2>
          <p className="lp-editorial-sub">
            Từ lúc mở ứng dụng tới khi chốt xong mâm cơm cả nhà chỉ mất vài chục giây.
          </p>
        </div>

        {/* Thanh mốc số 01 — 02 — 03 — 04 tự vẽ nối liền theo nhịp cuộn & đồng bộ sáng khi rê chuột vào từng bước */}
        <div className="lp-steps-timeline" aria-hidden="true" data-lp-reveal="timeline">
          <div className="lp-steps-timeline-line" />
          {PROCESS_STEPS.map(({ stepNo }, idx) => (
            <div
              key={stepNo}
              className={`lp-steps-timeline-node ${hoveredStep === stepNo ? 'is-highlighted' : ''}`}
              style={{ '--lp-node-idx': idx }}
            >
              <span>{stepNo}</span>
            </div>
          ))}
        </div>

        {/* 4 thẻ minh họa xuất hiện lần lượt, đồng bộ nổi bật với mốc số phía trên khi di chuột */}
        <div className="lp-steps-showcase">
          {PROCESS_STEPS.map(({ stepNo, title, desc }, idx) => (
            <article
              key={stepNo}
              className="lp-step-box"
              data-lp-reveal="up"
              style={{ '--lp-delay': `${idx * 100}ms` }}
              onMouseEnter={() => setHoveredStep(stepNo)}
              onMouseLeave={() => setHoveredStep(null)}
            >
              <span className="lp-step-box-mobile-num" aria-hidden="true">
                {stepNo}
              </span>
              <StepVisual stepNo={stepNo} />
              <div className="lp-step-box-copy">
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
