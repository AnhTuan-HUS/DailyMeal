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
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Pencil, Plus, Trash2, Users } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { spiceLabel } from '@/utils/family'
import {
  getActivityLevelOption,
  getMissingNutritionLabels,
  getSexLabel,
  isProfileMissingNutrition,
  isSelfProfile,
} from '@/services/eatingProfilesApi'
import MemberFormModal from '@/components/family/MemberFormModal'

const ROLE_DISPLAY_NAMES = {
  'ban-than': 'Chủ hộ',
  me: 'Mẹ',
  bo: 'Bố',
  'vo-chong': 'Vợ / Chồng',
  'con-gai': 'Con gái',
  'con-trai': 'Con trai',
  ong: 'Ông',
  ba: 'Bà',
  khac: '',
}

/** Tạo dòng mô tả "Mục tiêu" hiển thị trên thẻ thành viên (dùng mục tiêu tự nhập hoặc suy luận từ mức vận động & độ tuổi). */
function getMemberGoalText(member) {
  if (member?.goal && String(member.goal).trim()) return member.goal.trim()
  if (member?.isChild) return 'Tăng trưởng thể chất, phát triển chiều cao và đủ năng lượng'
  if (member?.isElderly) return 'Ăn thanh đạm, dễ tiêu hóa và cân bằng dưỡng chất'
  const act = member?.activity_level
  if (act === 'HEAVY') return 'Năng lượng cao, giàu đạm, phục hồi thể lực tốt'
  if (act === 'MODERATE') return 'Cân bằng dinh dưỡng, đủ đạm và vitamin mỗi ngày'
  return 'Duy trì cân nặng, ăn lành mạnh, hài hòa dinh dưỡng'
}

/** Tạo dòng mô tả "Khẩu vị" từ danh sách món thích, mức độ ăn cay và các nguyên liệu không thích/kiêng. */
function getMemberTasteText(member) {
  const parts = []
  if (Array.isArray(member?.likes) && member.likes.length > 0) {
    parts.push(`Thích ${member.likes.join(', ')}`)
  }
  const sp = Number(member?.spiceLevel)
  if (Number.isFinite(sp)) {
    if (sp === 0) parts.push('không ăn cay')
    else if (sp === 1) parts.push('ăn cay rất nhẹ')
    else if (sp >= 3) parts.push(spiceLabel(sp).toLowerCase())
  }
  if (Array.isArray(member?.cannotEat) && member.cannotEat.length > 0) {
    parts.push(`kiêng ${member.cannotEat.join(', ')}`)
  }
  if (Array.isArray(member?.dislikes) && member.dislikes.length > 0) {
    parts.push(`không thích ${member.dislikes.join(', ')}`)
  }
  if (parts.length === 0) return 'Khẩu vị hài hòa, dễ ăn theo mâm cơm gia đình'
  const joined = parts.join(', ')
  return joined.charAt(0).toUpperCase() + joined.slice(1)
}

export default function FamilyPage() {
  const { user } = useAuth()
  const {
    members,
    incompleteMembers,
    focusedMemberId,
    setFocusedMemberId,
    addMember,
    updateMember,
    removeMember,
    familySyncStatus,
  } = useApp()
  const toast = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [editingMember, setEditingMember] = useState(null)

  // Khi người dùng bấm vào một thành viên từ modal nhắc cập nhật dinh dưỡng (HomePage / PlanPage), mở thẳng form sửa thành viên đó
  useEffect(() => {
    if (focusedMemberId != null) {
      const target = members.find(m => m.id === focusedMemberId)
      if (target) {
        setEditingMember(target)
        setModalOpen(true)
      }
      setFocusedMemberId(null)
    }
  }, [focusedMemberId, members, setFocusedMemberId])

  /** Tóm tắt số lượng thành viên theo nhóm tuổi (VD: "Gia đình 4 thành viên · 2 Người lớn, 2 Trẻ em"). */
  const familySummaryText = useMemo(() => {
    if (!members || members.length === 0) return ''
    const childCount = members.filter(m => m.isChild).length
    const elderlyCount = members.filter(m => !m.isChild && m.isElderly).length
    const adultCount = Math.max(0, members.length - childCount - elderlyCount)
    const breakdown = []
    if (adultCount > 0) breakdown.push(`${adultCount} Người lớn`)
    if (childCount > 0) breakdown.push(`${childCount} Trẻ em`)
    if (elderlyCount > 0) breakdown.push(`${elderlyCount} Người cao tuổi`)
    return `Gia đình ${members.length} thành viên${breakdown.length > 0 ? ` · ${breakdown.join(', ')}` : ''}`
  }, [members])

  function handleOpenAdd() {
    setEditingMember(null)
    setModalOpen(true)
  }

  function handleOpenEdit(member) {
    setEditingMember(member)
    setModalOpen(true)
  }

  function handleSaveMember(cleanData) {
    if (editingMember?.id) {
      updateMember(editingMember.id, cleanData)
      toast(`Đã cập nhật hồ sơ ${cleanData.name}`)
    } else {
      addMember(cleanData)
      toast(`Đã thêm ${cleanData.name} vào gia đình`)
    }
    setModalOpen(false)
    setEditingMember(null)
  }

  function handleDeleteMember(member) {
    if (!member) return
    if (!window.confirm(`Bạn có chắc muốn xóa thành viên "${member.name}" khỏi danh sách gia đình?`)) {
      return
    }
    removeMember(member.id)
    toast(`Đã xóa ${member.name} khỏi gia đình`)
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
          {familySyncStatus === 'synced' && (
            <span className="fm-sync-note">● Đã đồng bộ hồ sơ dinh dưỡng</span>
          )}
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
          {members.map((m, idx) => {
            const isSelf = isSelfProfile(m, user?.fullName) || m.role === 'ban-than'
            const relationText = m.relationLabel || ROLE_DISPLAY_NAMES[m.role] || ''
            const showRelationInTitle =
              relationText &&
              relationText !== 'Chủ hộ' &&
              !m.name.toLowerCase().includes(`(${relationText.toLowerCase()})`)
            const displayName = showRelationInTitle ? `${m.name} (${relationText})` : m.name

            const badgeLabel =
              isSelf || idx === 0 && m.role === 'ban-than'
                ? 'Người nấu chính · Chủ hộ'
                : 'Thành viên'
            const isPrimaryBadge = badgeLabel !== 'Thành viên'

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
            const tasteText = getMemberTasteText(m)

            return (
              <article
                key={m.id}
                className={`fm-card${missingNutrition ? ' is-incomplete' : ''}`}
              >
                <div className="fm-card-top">
                  <div className="fm-card-title-group">
                    <h2 className="fm-card-name">{displayName}</h2>
                    <div className="fm-badge-row">
                      <span className={`fm-role-pill${isPrimaryBadge ? ' is-primary' : ''}`}>
                        {badgeLabel}
                      </span>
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

                {/* Mục tiêu & Khẩu vị rõ ràng giống bố cục Hình 1 */}
                <div className="fm-card-details">
                  <p>
                    <strong>Mục tiêu:</strong> {goalText}
                  </p>
                  <p>
                    <strong>Khẩu vị:</strong> {tasteText}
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

      {/* Modal Thêm / Chỉnh sửa thành viên (không có avatar) */}
      <MemberFormModal
        open={modalOpen}
        member={editingMember}
        onClose={() => {
          setModalOpen(false)
          setEditingMember(null)
        }}
        onSubmit={handleSaveMember}
      />
    </section>
  )
}
