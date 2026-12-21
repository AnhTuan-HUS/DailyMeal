/**
 * @file pages/FamilyPage.jsx
 * @description Trang quản lý Gia đình & Cá nhân hóa hồ sơ ăn uống (`eating_profile`).
 * Kết nối trực tiếp với tầng Service `/api/v1/eating-profiles` thông qua `AppContext` để
 * tạo, cập nhật, xóa thành viên cùng 3 trường dinh dưỡng (`birth_year`, `sex`, `activity_level`).
 */
import { useState, useMemo } from 'react'
import { useApp } from '@/context/AppContext'
import { useAuth } from '@/context/AuthContext'
import { useToast } from '@/context/ToastContext'
import { isSelfProfile } from '@/services/eatingProfilesApi'
import MemberModal from '../components/family/MemberModal'
import MembersTab from '../components/family/MembersTab'
import ProfileTab from '../components/family/ProfileTab'
import HistoryTab from '../components/family/HistoryTab'

const TABS = [
  { id: 'members', label: 'Thành viên', ico: '♧' },
  { id: 'profile', label: 'Hồ sơ bữa ăn', ico: '☰' },
  { id: 'history', label: 'Lịch sử 7 ngày', ico: '◷' },
]

/**
 * Trang Gia đình gồm 3 tab: Thành viên (`eating_profile`), Hồ sơ bữa ăn chung và Lịch sử 7 ngày.
 *
 * Đầu vào:
 *   onShowRecipe (Function): Điều hướng sang trang chi tiết món ăn.
 * Đầu ra:
 *   JSX.Element
 */
export default function FamilyPage({ onShowRecipe }) {
  const toast = useToast()
  const { user } = useAuth()
  const {
    members,
    membersLoading,
    incompleteMembers,
    addMember,
    updateMember,
    removeMember,
    mealProfile,
    updateMealProfile,
    history,
    setHistoryStatus,
  } = useApp()

  const [tab, setTab] = useState('members')
  const [modal, setModal] = useState(null) // null | { member: null | object, defaultRole?: string }

  const hasSelfProfile = useMemo(
    () => members.some(m => isSelfProfile(m, user?.fullName)),
    [members, user?.fullName]
  )

  async function handleSave(data) {
    if (modal.member) {
      await updateMember(modal.member.id, data)
      toast(`Đã cập nhật hồ sơ ${data.name}`)
    } else {
      await addMember(data)
      toast(`Đã thêm ${data.name} vào gia đình`)
    }
    setModal(null)
  }

  async function handleDelete(member) {
    try {
      await removeMember(member.id)
      toast(`Đã xóa ${member.name} khỏi gia đình`)
    } catch (err) {
      toast(err?.message || `Không thể xóa hồ sơ ${member.name}`)
    }
  }

  function handleStatus(daysAgo, status, swappedTo) {
    setHistoryStatus(daysAgo, status, swappedTo)
    toast('Đã cập nhật lịch sử bữa ăn')
  }

  return (
    <section id="page-family">
      <div className="section-head">
        <p>Quản lý hồ sơ dinh dưỡng của bản thân và các thành viên để DailyMeal gợi ý mâm cơm chuẩn cho cả nhà.</p>
        {tab === 'members' && (
          <div className="fam-head-actions">
            {!hasSelfProfile && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setModal({ member: null, defaultRole: 'ban-than' })}
              >
                + Hồ sơ bản thân
              </button>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => setModal({ member: null, defaultRole: 'khac' })}
            >
              + Thêm thành viên
            </button>
          </div>
        )}
      </div>

      <div className="fam-tabs" role="tablist" aria-label="Quản lý gia đình">
        {TABS.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`fam-tab${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            <span>{t.ico}</span>
            {t.label}
            {t.id === 'members' && <em className="fam-tab-count">{members.length}</em>}
            {t.id === 'members' && incompleteMembers.length > 0 && (
              <em
                className="fam-tab-warn"
                title={`${incompleteMembers.length} hồ sơ thiếu thông tin dinh dưỡng`}
              >
                {incompleteMembers.length} thiếu
              </em>
            )}
          </button>
        ))}
      </div>

      {tab === 'members' && (
        <MembersTab
          members={members}
          loading={membersLoading}
          userFullName={user?.fullName || ''}
          onAdd={() => setModal({ member: null, defaultRole: 'khac' })}
          onAddSelf={() => setModal({ member: null, defaultRole: 'ban-than' })}
          onEdit={m => setModal({ member: m })}
          onDelete={handleDelete}
        />
      )}
      {tab === 'profile' && (
        <ProfileTab
          members={members}
          profile={mealProfile}
          onChange={updateMealProfile}
          onShowRecipe={onShowRecipe}
          onOpenMemberUpdate={member => {
            setTab('members')
            setModal({ member })
          }}
        />
      )}
      {tab === 'history' && (
        <HistoryTab history={history} onSetStatus={handleStatus} onShowRecipe={onShowRecipe} />
      )}

      {modal && (
        <MemberModal
          member={modal.member}
          defaultRole={modal.defaultRole}
          onClose={() => setModal(null)}
          onSave={handleSave}
        />
      )}
    </section>
  )
}
