/**
 * @file pages/FamilyPage.jsx
 * @description Trang Quản lý gia đình theo bố cục 2 cột tinh gọn (không hiển thị avatar):
 *   - Tiêu đề "Quản lý gia đình" + nút "+ Thêm thành viên" góc trên phải.
 *   - Thẻ tóm tắt quy mô gia đình (Người lớn / Trẻ em / Cao tuổi).
 *   - Khi chưa thêm thành viên nào (mặc định tài khoản mới = 0 thành viên): hiện màn hình chờ trống sạch sẽ.
 *   - Lưới 2 cột các thẻ thành viên: Tên (Vai trò), nhãn Chủ hộ / Thành viên, nút Sửa / Xóa,
 *     thông số Tuổi · Giới tính · Vận động (kèm Chiều cao / Cân nặng nếu có), Mục tiêu & Khẩu vị / Dị ứng.
 *   - Đồng bộ trực tiếp với Backend `/api/v1/eating-profiles` và hỗ trợ nhắc cập nhật dinh dưỡng Issue #56.
 */
import { useMemo, useState } from 'react'
import { AlertTriangle, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useFamilyPlan } from '@/context/FamilyPlanContext'
import {
  getActivityLevelOption,
  getMissingNutritionLabels,
  getSexLabel,
  isProfileMissingNutrition,
} from '@/services/eatingProfilesApi'
import MemberFormModal from '@/components/family/MemberFormModal'

const ROLE_DISPLAY_NAMES = {
  'ban-than': 'Bản thân',
  me: 'Mẹ',
  bo: 'Bố',
  'vo-chong': 'Vợ / Chồng',
  'con-gai': 'Con gái',
  'con-trai': 'Con trai',
  ong: 'Ông',
  ba: 'Bà',
  khac: '',
}

/** Tạo dòng mô tả "Mục tiêu" hiển thị trên thẻ thành viên (ưu tiên mục tiêu tự nhập, dự phòng theo mức vận động & độ tuổi). */
function getMemberGoalText(member) {
  if (member?.goal && String(member.goal).trim()) return member.goal.trim()
  if (member?.isChild) return 'Tăng trưởng thể chất, phát triển chiều cao và đủ năng lượng'
  if (member?.isElderly) return 'Ăn thanh đạm, dễ tiêu hóa và cân bằng dưỡng chất'
  const act = member?.activity_level
  if (act === 'HEAVY') return 'Năng lượng cao, giàu đạm, phục hồi thể lực tốt'
  if (act === 'MODERATE') return 'Cân bằng dinh dưỡng, đủ đạm và vitamin mỗi ngày'
  return 'Duy trì cân nặng, ăn lành mạnh, hài hòa dinh dưỡng'
}

export default function FamilyPage() {
  const {
    members,
    incompleteMembers,
    focusedMemberId,
    setFocusedMemberId,
    addMember,
    updateMember,
    removeMember,
  } = useFamilyPlan()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingMember, setEditingMember] = useState(null)

  // Dẫn xuất trực tiếp thành viên được mở từ modal nhắc cập nhật dinh dưỡng (HomePage / PlanPage) mà không gọi setState trong effect
  const focusedMember = useMemo(
    () => (focusedMemberId != null ? members.find(m => m.id === focusedMemberId) || null : null),
    [focusedMemberId, members]
  )
  const effectiveEditingMember = editingMember || focusedMember
  const isModalOpen = modalOpen || Boolean(focusedMember)

  /** Tóm tắt gọn số lượng thành viên gia đình (VD: "Gia đình 3 thành viên"). */
  const familySummaryText = useMemo(() => {
    if (!members || members.length === 0) return ''
    return `Gia đình ${members.length} thành viên`
  }, [members])

  function handleOpenAdd() {
    setFocusedMemberId(null)
    setEditingMember(null)
    setModalOpen(true)
  }

  function handleOpenEdit(member) {
    setFocusedMemberId(null)
    setEditingMember(member)
    setModalOpen(true)
  }

  function handleCloseModal() {
    setModalOpen(false)
    setEditingMember(null)
    setFocusedMemberId(null)
  }

  function handleSaveMember(cleanData) {
    if (effectiveEditingMember?.id) {
      updateMember(effectiveEditingMember.id, cleanData)
    } else {
      addMember(cleanData)
    }
    handleCloseModal()
  }

  /** Xóa thành viên ngay lập tức, không hiện hộp thoại xác nhận hay thông báo nổi. */
  function handleDeleteMember(member) {
    if (!member) return
    removeMember(member.id)
  }

  return (
    <section id="page-family" className="fm-page">
      {/* Đầu trang: Tiêu đề + Mô tả (trái) & Nút "+ Thêm thành viên" (phải) */}
      <header className="fm-head">
        <div className="fm-head-copy">
          <h1 className="fm-title">Quản lý gia đình</h1>
          <p className="fm-subtitle">
            Quản lý thành viên, độ tuổi và nhu cầu dinh dưỡng để DailyMeal tối ưu lượng thức ăn và dinh dưỡng cho từng bữa cơm
          </p>
        </div>

        <button type="button" className="fm-btn-add" onClick={handleOpenAdd}>
          <Plus size={16} strokeWidth={2.3} aria-hidden="true" />
          <span>Thêm thành viên</span>
        </button>
      </header>

      {/* Pill tóm tắt số thành viên (chỉ hiển thị khi đã có thành viên) */}
      {members.length > 0 && (
        <div className="fm-summary-row">
          <span className="fm-summary-pill">{familySummaryText}</span>
        </div>
      )}

      {/* Cảnh báo hồ sơ cũ thiếu Năm sinh / Giới tính (Issue #56) */}
      {incompleteMembers.length > 0 && (
        <div className="fm-incomplete-banner" role="alert">
          <div className="fm-incomplete-left">
            <AlertTriangle size={17} strokeWidth={2.2} aria-hidden="true" />
            <div>
              <strong>
                Cần bổ sung Năm sinh &amp; Giới tính ({incompleteMembers.length} thành viên)
              </strong>
              <span>
                Cập nhật cho {incompleteMembers.map(m => m.name).join(', ')} để hệ thống tính chính xác nhu cầu dinh dưỡng.
              </span>
            </div>
          </div>
          <button
            type="button"
            className="fm-btn-fix"
            onClick={() => handleOpenEdit(incompleteMembers[0])}
          >
            Cập nhật ngay
          </button>
        </div>
      )}

      {/* Trạng thái trống khi chưa có thành viên nào HOẶC Lưới 2 cột thẻ thành viên (không có avatar) */}
      {members.length === 0 ? (
        <div className="fm-empty-card">
          <div className="fm-empty-icon" aria-hidden="true">
            <Users size={30} strokeWidth={1.8} />
          </div>
          <h2>Chưa có thành viên nào</h2>
          <p>
            Hãy thêm thành viên trong gia đình cùng năm sinh, giới tính và khẩu vị để DailyMeal gợi ý mâm cơm vừa vặn và tránh nguyên liệu dị ứng cho cả nhà.
          </p>
          <button type="button" className="fm-btn-add" onClick={handleOpenAdd}>
            <Plus size={16} strokeWidth={2.3} aria-hidden="true" />
            <span>Thêm thành viên đầu tiên</span>
          </button>
        </div>
      ) : (
        <div className="fm-grid">
          {members.map(m => {
            const relationText = m.relationLabel || ROLE_DISPLAY_NAMES[m.role] || ''
            const showRelationInTitle =
              relationText &&
              relationText !== 'Chủ hộ' &&
              relationText !== 'Bản thân' &&
              m.name.trim().toLowerCase() !== relationText.trim().toLowerCase() &&
              !m.name.toLowerCase().includes(`(${relationText.toLowerCase()})`)
            const displayName = showRelationInTitle ? `${m.name} (${relationText})` : m.name

            const sexLabel = getSexLabel(m.sex)
            const activityOpt = getActivityLevelOption(m.activity_level)
            const missingNutrition = isProfileMissingNutrition(m)
            const missingLabels = missingNutrition ? getMissingNutritionLabels(m) : []

            const statParts = [
              typeof m.age === 'number' ? `${m.age} tuổi` : null,
              sexLabel || null,
              m.heightCm ? `Chiều cao: ${m.heightCm}cm` : null,
              m.weightKg ? `Cân nặng: ${m.weightKg}kg` : null,
              !m.heightCm && !m.weightKg && activityOpt?.fullLabel ? activityOpt.fullLabel : null,
            ].filter(Boolean)

            const goalText = getMemberGoalText(m)

            return (
              <article
                key={m.id}
                className={`fm-card${missingNutrition ? ' is-incomplete' : ''}`}
              >
                <div className="fm-card-top">
                  <div className="fm-card-title-group">
                    <h2 className="fm-card-name">{displayName}</h2>
                    <div className="fm-badge-row">
                      <span className="fm-role-pill">Thành viên</span>
                      {m.isChild && <span className="fm-stage-pill is-child">Trẻ em</span>}
                      {!m.isChild && m.isElderly && <span className="fm-stage-pill is-elderly">Cao tuổi</span>}
                    </div>
                  </div>

                  <div className="fm-card-actions">
                    <button
                      type="button"
                      className="fm-icon-btn"
                      onClick={() => handleOpenEdit(m)}
                      aria-label={`Chỉnh sửa ${m.name}`}
                      title="Chỉnh sửa thông tin"
                    >
                      <Pencil size={16} strokeWidth={1.9} />
                    </button>
                    <button
                      type="button"
                      className="fm-icon-btn is-danger"
                      onClick={() => handleDeleteMember(m)}
                      aria-label={`Xóa ${m.name}`}
                      title="Xóa thành viên"
                    >
                      <Trash2 size={16} strokeWidth={1.9} />
                    </button>
                  </div>
                </div>

                {/* Dòng chỉ số cơ bản: Tuổi · Giới tính · Chiều cao · Cân nặng / Vận động */}
                <p className="fm-card-stats">
                  {statParts.length > 0 ? statParts.join(' · ') : 'Chưa cập nhật độ tuổi và giới tính'}
                </p>

                {missingNutrition && (
                  <button
                    type="button"
                    className="fm-missing-pill"
                    onClick={() => handleOpenEdit(m)}
                  >
                    <AlertTriangle size={12} strokeWidth={2.2} aria-hidden="true" />
                    <span>Thiếu {missingLabels.join(', ')} — bấm để bổ sung</span>
                  </button>
                )}

                {/* Mục tiêu & Dị ứng */}
                <div className="fm-card-details">
                  <p>
                    <strong>Mục tiêu:</strong> {goalText}
                  </p>
                  {Array.isArray(m.allergies) && m.allergies.length > 0 && (
                    <p className="fm-allergy-line">
                      <strong>Dị ứng (tránh tuyệt đối):</strong>{' '}
                      <span>{m.allergies.join(', ')}</span>
                    </p>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Modal Thêm / Chỉnh sửa thành viên (mount có điều kiện để luôn khởi tạo form sạch) */}
      {isModalOpen && (
        <MemberFormModal
          key={effectiveEditingMember?.id || 'new-member'}
          open
          member={effectiveEditingMember}
          onClose={handleCloseModal}
          onSubmit={handleSaveMember}
        />
      )}
    </section>
  )
}
