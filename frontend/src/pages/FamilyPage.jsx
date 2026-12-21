/**
 * @file pages/FamilyPage.jsx
 * @description Trang Gia đình tinh gọn ("Hồ sơ & Khẩu vị gia đình"):
 * Header gọn 1 dòng, Split View 30/70 quản lý thành viên với Avatar minh họa SVG,
 * Tranh minh họa mâm cơm gia đình ở cột trái, Bức tranh khẩu vị cả nhà ở cột phải,
 * Nếp nấu chung & Cảnh báo công thức 50/50, cùng Nhật ký 7 ngày thu gọn cuối trang.
 */
import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, Pencil, Plus, UserPlus, X } from 'lucide-react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { prefLabel } from '@/utils/family'
import {
  getActivityLevelOption,
  getMissingNutritionLabels,
  getSexLabel,
  isProfileMissingNutrition,
  isSelfProfile,
} from '@/services/eatingProfilesApi'
import {
  FamilyTableIllustration,
  MemberAvatar,
} from '@/components/family/FamilyIllustrations'
import MemberProfileEditor from '@/components/family/MemberProfileEditor'
import ProfileTab from '@/components/family/ProfileTab'
import HistoryTab from '@/components/family/HistoryTab'

export default function FamilyPage({ onShowRecipe }) {
  const { user, isAuthenticated } = useAuth()
  const {
    catalogDishes,
    members,
    incompleteMembers,
    focusedMemberId,
    setFocusedMemberId,
    addMember,
    updateMember,
    removeMember,
    mealProfile,
    updateMealProfile,
    familyMeta,
    updateFamilyMeta,
    familySyncStatus,
    history,
    setHistoryStatus,
  } = useApp()
  const toast = useToast()

  const [selectedMemberId, setSelectedMemberId] = useState(() => members[0]?.id ?? null)
  const [addingNew, setAddingNew] = useState(false)
  const [newMemberPreset, setNewMemberPreset] = useState({ role: 'khac', name: '' })
  const [editingKitchenName, setEditingKitchenName] = useState(false)
  const [kitchenNameDraft, setKitchenNameDraft] = useState('')

  // Tự động chọn đúng thành viên khi điều hướng từ modal nhắc cập nhật dinh dưỡng (HomePage / PlanPage)
  useEffect(() => {
    if (focusedMemberId != null) {
      setAddingNew(false)
      setSelectedMemberId(focusedMemberId)
      setFocusedMemberId(null)
    }
  }, [focusedMemberId, setFocusedMemberId])

  const hasSelfProfile = useMemo(
    () => members.some(m => isSelfProfile(m, user?.fullName)),
    [members, user?.fullName]
  )

  const activeMember = useMemo(() => {
    if (addingNew) return null
    return members.find(m => m.id === selectedMemberId) || members[0] || null
  }, [addingNew, members, selectedMemberId])

  const defaultFamilyName = useMemo(() => {
    if (familyMeta?.familyName?.trim()) return familyMeta.familyName.trim()
    if (isAuthenticated && user?.fullName) return `Bếp nhà ${user.fullName}`
    return 'Bếp nhà mình'
  }, [familyMeta, isAuthenticated, user])

  function startEditKitchenName() {
    setKitchenNameDraft(defaultFamilyName)
    setEditingKitchenName(true)
  }

  function saveKitchenName(e) {
    e.preventDefault()
    updateFamilyMeta({ familyName: kitchenNameDraft.trim() })
    setEditingKitchenName(false)
    toast('Đã cập nhật tên không gian bếp')
  }

  function handleCreateMember(data) {
    const created = addMember(data)
    setAddingNew(false)
    if (created?.id) setSelectedMemberId(created.id)
    toast(`Đã thêm ${data.name} vào gia đình`)
  }

  function handleDeleteMember(id) {
    const target = members.find(m => m.id === id)
    const remaining = members.filter(m => m.id !== id)
    removeMember(id)
    setSelectedMemberId(remaining[0]?.id ?? null)
    if (target) toast(`Đã xóa ${target.name} khỏi danh sách gia đình`)
  }

  return (
    <section id="page-family" className="oft-page">
      {/* KHU VỰC 1: PAGE HEADER GỌN GÀNG + THANH TÓM TẮT 1 DÒNG */}
      <header className="oft-compact-header">
        <h1 className="oft-title">Bữa cơm của gia đình</h1>

        <div className="oft-summary-bar">
          <div className="oft-summary-left">
            {editingKitchenName ? (
              <form className="oft-inline-name-form" onSubmit={saveKitchenName}>
                <input
                  type="text"
                  value={kitchenNameDraft}
                  onChange={e => setKitchenNameDraft(e.target.value)}
                  placeholder="Tên không gian bếp..."
                  aria-label="Tên không gian bếp"
                  autoFocus
                />
                <button type="submit" className="oft-inline-icon-btn is-save" aria-label="Lưu tên bếp">
                  <Check size={14} />
                </button>
                <button
                  type="button"
                  className="oft-inline-icon-btn"
                  aria-label="Hủy"
                  onClick={() => setEditingKitchenName(false)}
                >
                  <X size={14} />
                </button>
              </form>
            ) : (
              <span className="oft-kitchen-name">
                <strong>{defaultFamilyName}</strong>
                <button
                  type="button"
                  className="oft-inline-edit-btn"
                  aria-label="Đổi tên không gian bếp"
                  onClick={startEditKitchenName}
                >
                  <Pencil size={13} />
                </button>
              </span>
            )}

            <span className="oft-summary-sep" aria-hidden="true">•</span>
            <span className="oft-summary-stat"><strong>{members.length}</strong> thành viên</span>
            <span className="oft-summary-sep" aria-hidden="true">•</span>

            <div className="oft-summary-servings">
              <span>Khẩu phần mặc định:</span>
              <div className="oft-stepper">
                <button
                  type="button"
                  aria-label="Giảm khẩu phần"
                  onClick={() =>
                    updateMealProfile({ defaultServings: Math.max(1, mealProfile.defaultServings - 1) })
                  }
                >
                  −
                </button>
                <strong>{mealProfile.defaultServings} người</strong>
                <button
                  type="button"
                  aria-label="Tăng khẩu phần"
                  onClick={() =>
                    updateMealProfile({ defaultServings: Math.min(12, mealProfile.defaultServings + 1) })
                  }
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="oft-summary-actions">
            {!hasSelfProfile && (
              <button
                type="button"
                className="oft-btn-outline"
                onClick={() => {
                  setNewMemberPreset({ role: 'ban-than', name: user?.fullName || 'Bản thân' })
                  setAddingNew(true)
                }}
              >
                <UserPlus size={15} strokeWidth={2.1} />
                <span>Thêm hồ sơ của tôi</span>
              </button>
            )}
            <button
              type="button"
              className="oft-btn-accent"
              onClick={() => {
                setNewMemberPreset({ role: 'khac', name: '' })
                setAddingNew(true)
              }}
            >
              <Plus size={15} strokeWidth={2.2} />
              <span>Thêm thành viên</span>
            </button>
          </div>
        </div>

        {/* Banner nhắc cập nhật ngay nếu có hồ sơ cũ thiếu năm sinh hoặc giới tính (Issue #56) */}
        {incompleteMembers.length > 0 && (
          <div className="oft-incomplete-banner" role="alert">
            <div className="oft-incomplete-banner-left">
              <AlertTriangle size={17} strokeWidth={2.2} aria-hidden="true" />
              <div>
                <strong>
                  Chưa đủ thông tin để tính dinh dưỡng ({incompleteMembers.length} thành viên)
                </strong>
                <span>
                  Bổ sung Năm sinh và Giới tính cho{' '}
                  {incompleteMembers.map(m => m.name).join(', ')} để gợi ý mâm cơm chuẩn năng lượng.
                </span>
              </div>
            </div>
            <button
              type="button"
              className="oft-btn-fix"
              onClick={() => {
                setAddingNew(false)
                setSelectedMemberId(incompleteMembers[0].id)
              }}
            >
              Cập nhật ngay
            </button>
          </div>
        )}
      </header>

      {/* KHU VỰC 2: THÀNH VIÊN & KHẨU VỊ CÁ NHÂN (SPLIT VIEW 30% / 70%) */}
      <section className="oft-section oft-workspace" aria-label="Thành viên và hồ sơ khẩu vị">
        <div className="oft-split-layout">
          <div className="oft-left-col">
            <aside className="oft-member-rail" aria-label="Danh sách thành viên gia đình">
              {members.length === 0 ? (
                <div className="oft-rail-empty">
                  <p>Chưa có thành viên nào. Bấm &ldquo;Thêm thành viên&rdquo; để bắt đầu thiết lập khẩu vị.</p>
                </div>
              ) : (
                members.map(m => {
                  const isSelected = !addingNew && activeMember?.id === m.id
                  const isSelf = isSelfProfile(m, user?.fullName)
                  const missingNutrition = isProfileMissingNutrition(m)
                  const missingText = missingNutrition ? getMissingNutritionLabels(m).join(', ') : ''
                  const stageBadge = m.isChild ? 'Trẻ nhỏ' : m.isElderly ? 'Cao tuổi' : null
                  const sexLabel = getSexLabel(m.sex)
                  const activityOpt = getActivityLevelOption(m.activity_level)
                  const nutritionMetaParts = [
                    typeof m.age === 'number' ? `${m.age} tuổi` : null,
                    sexLabel || null,
                    activityOpt?.fullLabel || null,
                  ].filter(Boolean)

                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`oft-member-item${isSelected ? ' is-selected' : ''}${missingNutrition ? ' is-incomplete' : ''}`}
                      onClick={() => {
                        setAddingNew(false)
                        setSelectedMemberId(m.id)
                      }}
                    >
                      <MemberAvatar
                        member={m}
                        size={42}
                        className={isSelected ? 'is-selected' : ''}
                      />

                      <div className="oft-member-meta">
                        <div className="oft-member-top">
                          <strong>{m.name}</strong>
                          {isSelf && <span className="oft-self-tag">Bạn</span>}
                          {stageBadge && <span className="oft-stage-tag">{stageBadge}</span>}
                        </div>
                        <span className="oft-member-sub">
                          {nutritionMetaParts.length > 0 ? nutritionMetaParts.join(' · ') : 'Chưa cập nhật chỉ số'}
                        </span>
                        {missingNutrition ? (
                          <span className="oft-member-warn-pill">
                            <AlertTriangle size={11} strokeWidth={2.2} aria-hidden="true" />
                            <span>Thiếu {missingText} — Cập nhật ngay</span>
                          </span>
                        ) : (
                          <span className="oft-member-taste">
                            {m.allergies.length > 0
                              ? `Dị ứng: ${m.allergies.join(', ')}`
                              : prefLabel(m)}
                          </span>
                        )}
                      </div>
                    </button>
                  )
                })
              )}
            </aside>

            <FamilyTableIllustration />
          </div>

          <div className="oft-right-col">
            <div className="oft-editor-pane">
              <MemberProfileEditor
                member={activeMember}
                isNew={addingNew}
                defaultRole={newMemberPreset.role}
                defaultName={newMemberPreset.name}
                userFullName={user?.fullName || ''}
                syncStatus={familySyncStatus}
                onUpdate={updateMember}
                onCreate={handleCreateMember}
                onCancelNew={() => setAddingNew(false)}
                onDelete={handleDeleteMember}
              />
            </div>
          </div>
        </div>
      </section>

      {/* KHU VỰC 3: NẾP NẤU CHUNG & KIÊNG KỴ CẢ NHÀ (2 CỘT 50% / 50%) */}
      <ProfileTab
        members={members}
        profile={mealProfile}
        catalogDishes={catalogDishes}
        onChange={updateMealProfile}
        onShowRecipe={onShowRecipe}
      />

      {/* KHU VỰC 4: THANH TÓM TẮT NHẬT KÝ 7 NGÀY THU GỌN CUỐI TRANG */}
      <HistoryTab
        history={history}
        catalogDishes={catalogDishes}
        onSetStatus={setHistoryStatus}
        onShowRecipe={onShowRecipe}
      />
    </section>
  )
}
