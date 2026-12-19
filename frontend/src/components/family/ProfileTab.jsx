import { useState } from 'react'
import { AlertCircle, CheckCircle2, Eye, X } from 'lucide-react'
import { useToast } from '@/context/ToastContext'
import { stripDishEmoji } from '@/services/recipesApi'
import { collectAvoidTerms, findConflicts } from '@/utils/family'
import TagInput from './TagInput'

const EXCLUDE_SUGGESTIONS = ['Hành sống', 'Nội tạng', 'Dứa', 'Mướp đắng', 'Rau mùi', 'Cà tím']

const PREFERENCES = [
  { key: 'soft', label: 'Ưu tiên món mềm, dễ nhai', hint: 'Phù hợp trẻ nhỏ và người lớn tuổi' },
  { key: 'lowSalt', label: 'Nêm nếm ít mặn', hint: 'Giảm mặn nhẹ nhàng cho cả nhà' },
  { key: 'noSpicy', label: 'Hạn chế món cay', hint: 'Tránh món nhiều ớt hoặc tiêu cay nồng' },
  { key: 'lowSugar', label: 'Ít đường, ít ngọt', hint: 'Giảm vị ngọt đậm trong món kho, xào' },
]

export default function ProfileTab({ members, profile, catalogDishes = [], onChange, onShowRecipe }) {
  const { toast } = useToast()
  const [modalOpen, setModalOpen] = useState(false)

  const avoidTerms = collectAvoidTerms(members, profile.excluded)
  const affected = catalogDishes
    .map(dish => ({ dish, hits: findConflicts(dish, avoidTerms) }))
    .filter(item => item.hits.length > 0)

  const sampleList = affected.slice(0, 4)

  function togglePref(pref) {
    const next = !profile[pref.key]
    onChange({ [pref.key]: next })
    toast(`${pref.label}: ${next ? 'Đã bật' : 'Đã tắt'}`)
  }

  return (
    <section className="oft-section oft-shared-section" aria-labelledby="oft-shared-heading">
      <div className="oft-shared-grid">
        {/* Cột trái (50%): Nếp nấu chung & nguyên liệu cả nhà tránh */}
        <div className="oft-shared-col">
          <div>
            <span className="oft-eyebrow">NẾP NẤU CHUNG CỦA MÂM CƠM</span>
            <h2 id="oft-shared-heading" className="oft-h2">Khẩu vị &amp; kiêng kỵ cả nhà</h2>
          </div>

          <div className="oft-pref-list">
            {PREFERENCES.map(pref => (
              <div key={pref.key} className="oft-pref-row">
                <div>
                  <strong>{pref.label}</strong>
                  <p>{pref.hint}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(profile[pref.key])}
                  aria-label={pref.label}
                  className={`switch${profile[pref.key] ? ' on' : ''}`}
                  onClick={() => togglePref(pref)}
                />
              </div>
            ))}
          </div>

          <div className="oft-shared-exclude">
            <div className="oft-label-row">
              <span className="oft-label">Nguyên liệu cả gia đình cùng tránh</span>
            </div>
            <TagInput
              id="oft-family-excluded"
              value={profile.excluded}
              onChange={excluded => onChange({ excluded })}
              placeholder="Thêm nguyên liệu cả nhà không dùng..."
              suggestions={EXCLUDE_SUGGESTIONS}
              tone="warn"
              ingredientLookup
            />
          </div>
        </div>

        {/* Cột phải (50%): Cảnh báo món trong kho công thức (tinh gọn + modal chi tiết) */}
        <div className="oft-shared-col">
          <div className="oft-conflict-head">
            <div>
              <span className="oft-eyebrow">BỘ LỌC AN TOÀN TỰ ĐỘNG</span>
              <h3 className="oft-h2">Cảnh báo món trong kho công thức</h3>
            </div>
          </div>

          {affected.length === 0 ? (
            <div className="oft-safe-empty">
              <CheckCircle2 size={20} strokeWidth={1.8} />
              <div>
                <strong>Không có món nào xung đột</strong>
                <p>Toàn bộ {catalogDishes.length} công thức đều phù hợp với danh sách kiêng kỵ và dị ứng hiện tại.</p>
              </div>
            </div>
          ) : (
            <div className="oft-conflict-summary-box">
              <p className="oft-conflict-summary-text">
                Đang tự động ẩn và cảnh báo <strong>{affected.length} món</strong> trong tổng số {catalogDishes.length} công thức vì chứa{' '}
                <span>{avoidTerms.slice(0, 4).join(', ')}{avoidTerms.length > 4 ? ` và ${avoidTerms.length - 4} thành phần khác` : ''}</span>.
              </p>

              <div className="oft-conflict-list">
                {sampleList.map(({ dish, hits }) => (
                  <button
                    key={dish.id}
                    type="button"
                    className="oft-conflict-item"
                    onClick={() => onShowRecipe(dish.id)}
                  >
                    <div className="oft-conflict-main">
                      <AlertCircle size={15} strokeWidth={1.9} />
                      <div>
                        <strong>{stripDishEmoji(dish.name)}</strong>
                        <small>Chứa: {hits.map(h => h.term).join(', ')}</small>
                      </div>
                    </div>
                    <span className="oft-conflict-link">Xem món</span>
                  </button>
                ))}
              </div>

              {affected.length > sampleList.length && (
                <button
                  type="button"
                  className="oft-btn-ghost oft-conflict-modal-btn"
                  onClick={() => setModalOpen(true)}
                >
                  <Eye size={15} />
                  <span>Xem tất cả {affected.length} món bị cảnh báo</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal liệt kê đầy đủ danh sách món xung đột khi cần xem chi tiết */}
      {modalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="oft-conflicts-modal-title"
          onClick={e => {
            if (e.target === e.currentTarget) setModalOpen(false)
          }}
        >
          <div className="modal oft-conflicts-modal">
            <div className="modal-head">
              <div>
                <h3 id="oft-conflicts-modal-title">Món cần lưu ý ({affected.length} công thức)</h3>
                <p>Lọc theo dị ứng thành viên và nguyên liệu cả gia đình tránh: {avoidTerms.join(', ')}</p>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Đóng"
                onClick={() => setModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="oft-modal-list">
              {affected.map(({ dish, hits }) => (
                <button
                  key={dish.id}
                  type="button"
                  className="oft-conflict-item"
                  onClick={() => {
                    setModalOpen(false)
                    onShowRecipe(dish.id)
                  }}
                >
                  <div className="oft-conflict-main">
                    <AlertCircle size={15} strokeWidth={1.9} />
                    <div>
                      <strong>{stripDishEmoji(dish.name)}</strong>
                      <small>Chứa: {hits.map(h => h.term).join(', ')}</small>
                    </div>
                  </div>
                  <span className="oft-conflict-link">Xem công thức</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
