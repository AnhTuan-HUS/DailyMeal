/**
 * @file components/family/MembersTab.jsx
 * @description Tab quản lý danh sách hồ sơ ăn uống thành viên gia đình.
 * Hiển thị đầy đủ tuổi (`age` lấy từ API), giới tính (`sex`), mức độ vận động (`activity_level`),
 * và gắn banner/badge nhắc "Chưa đủ thông tin để tính dinh dưỡng — Cập nhật ngay" cho hồ sơ cũ thiếu `birth_year` hoặc `sex`.
 */
import { useState } from 'react'
import { Activity, AlertTriangle, ArrowRight, Calendar, Pencil, Plus, Trash2, User } from 'lucide-react'
import { roleOf, ageGroup, isChildMember, isElderlyMember } from '../../utils/family'
import {
  getActivityLevelLabel,
  getMissingNutritionLabels,
  getSexLabel,
  isProfileMissingNutrition,
  isSelfProfile,
} from '@/services/eatingProfilesApi'

/**
 * Tạo ghi chú dinh dưỡng ngắn gọn cho từng thành viên (tránh lỗi so sánh khi `age` là `null`).
 */
function memberNote(member) {
  if (Array.isArray(member.allergies) && member.allergies.length > 0) {
    return `Nhớ loại trừ ${member.allergies.join(', ').toLowerCase()} khỏi thực đơn.`
  }
  if (typeof member.age === 'number' && member.age < 6) {
    return 'Nên nêm nhạt, thái nhỏ và tránh món nhiều xương.'
  }
  if (isElderlyMember(member)) {
    return 'Ưu tiên món mềm, ít mặn và dễ tiêu.'
  }
  return ''
}

/**
 * Hiển thị thống kê nhanh, cảnh báo hồ sơ chưa hoàn thiện và lưới thẻ thành viên gia đình.
 *
 * Đầu vào:
 *   members (Array<object>): Danh sách hồ sơ ăn uống đã chuẩn hóa.
 *   loading (boolean): Trạng thái đang tải từ Backend.
 *   onAdd (Function): Mở modal thêm thành viên mới.
 *   onEdit (Function): Mở modal chỉnh sửa một thành viên.
 *   onDelete (Function): Xóa một thành viên.
 * Đầu ra:
 *   JSX.Element
 */
export default function MembersTab({
  members,
  loading = false,
  userFullName = '',
  onAdd,
  onAddSelf,
  onEdit,
  onDelete,
}) {
  const [confirmId, setConfirmId] = useState(null)

  const incompleteMembers = members.filter(isProfileMissingNutrition)

  const stats = [
    { label: 'Thành viên', value: members.length, ico: '♧', tone: '' },
    {
      label: 'Cần cập nhật dinh dưỡng',
      value: incompleteMembers.length,
      ico: incompleteMembers.length > 0 ? '!' : '✓',
      tone: incompleteMembers.length > 0 ? 'warn' : 'ok',
    },
    {
      label: 'Có dị ứng / kiêng',
      value: members.filter(m => Array.isArray(m.allergies) && m.allergies.length > 0).length,
      ico: '⚠',
      tone: '',
    },
    {
      label: 'Trẻ < 12t & từ 60t',
      value: members.filter(m => isChildMember(m) || isElderlyMember(m)).length,
      ico: '♡',
      tone: '',
    },
  ]

  return (
    <>
      <div className="fam-stats">
        {stats.map(s => (
          <div key={s.label} className="fam-stat">
            <span className={`fam-stat-ico${s.tone ? ` ${s.tone}` : ''}`}>{s.ico}</span>
            <div>
              <strong>{s.value}</strong>
              <small>{s.label}</small>
            </div>
          </div>
        ))}
      </div>

      {/* Banner nhắc ngay đầu danh sách khi có hồ sơ cũ thiếu birth_year hoặc sex */}
      {incompleteMembers.length > 0 && (
        <div className="fam-incomplete-banner" role="region" aria-label="Nhắc cập nhật thông tin dinh dưỡng">
          <div className="fam-incomplete-banner-body">
            <span className="fam-incomplete-banner-ico" aria-hidden="true">
              <AlertTriangle size={18} strokeWidth={2.2} />
            </span>
            <div>
              <strong>Chưa đủ thông tin để tính dinh dưỡng — Cập nhật ngay</strong>
              <p>
                Có {incompleteMembers.length} hồ sơ (
                {incompleteMembers.map(m => m.name).join(', ')}) đang thiếu năm sinh hoặc giới tính.
                Bổ sung ngay để DailyMeal tính chuẩn năng lượng và vi chất cho mâm cơm gia đình.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="fam-incomplete-banner-btn"
            onClick={() => onEdit(incompleteMembers[0])}
          >
            Cập nhật ngay
            <ArrowRight size={14} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      )}

      {loading && members.length === 0 ? (
        <div className="panel fam-empty">
          <div className="fam-empty-ico">♧</div>
          <h4>Đang tải hồ sơ gia đình...</h4>
          <p>Đang đồng bộ danh sách hồ sơ ăn uống từ máy chủ DailyMeal.</p>
        </div>
      ) : members.length === 0 ? (
        <div className="panel fam-empty">
          <div className="fam-empty-ico">♧</div>
          <h4>Chưa có hồ sơ ăn uống nào</h4>
          <p>
            Hãy thêm hồ sơ của chính bản thân bạn (kèm năm sinh, giới tính, mức độ vận động) hoặc các thành viên gia đình để DailyMeal tính chuẩn dinh dưỡng.
          </p>
          <div className="fam-empty-actions">
            {onAddSelf && (
              <button type="button" className="primary" onClick={onAddSelf}>
                + Thêm hồ sơ bản thân
              </button>
            )}
            <button type="button" className={onAddSelf ? 'btn-ghost' : 'primary'} onClick={onAdd}>
              + Thêm thành viên gia đình
            </button>
          </div>
        </div>
      ) : (
        <div className="fam-member-grid">
          {members.map(m => {
            const role = roleOf(m.role)
            const note = memberNote(m)
            const isIncomplete = isProfileMissingNutrition(m)
            const isSelf = isSelfProfile(m, userFullName)
            const missingLabels = isIncomplete ? getMissingNutritionLabels(m) : []
            const hasAge = typeof m.age === 'number' && Number.isFinite(m.age)
            const sexLabel = getSexLabel(m.sex)
            const activityLabel = getActivityLevelLabel(m.activity_level)

            return (
              <article
                key={m.id}
                className={`fam-card${isIncomplete ? ' fam-card--incomplete' : ''}`}
              >
                <div className="fam-card-top">
                  <div className="fam-avatar">{role.emoji}</div>
                  <div className="fam-card-id">
                    <div className="fam-card-name-row">
                      <strong>{m.name}</strong>
                      {isSelf && <span className="fam-self-badge">Bản thân</span>}
                    </div>
                    <span>
                      {role.label}
                      {' · '}
                      {hasAge ? `${m.age} tuổi` : 'Chưa có năm sinh'}
                      {' · '}
                      {ageGroup(m.age, m)}
                    </span>
                  </div>
                </div>

                {/* Badge cảnh báo cho hồ sơ cũ thiếu birth_year hoặc sex */}
                {isIncomplete && (
                  <button
                    type="button"
                    className="fam-missing-badge"
                    onClick={() => onEdit(m)}
                    title={`Thiếu ${missingLabels.join(', ')} — bấm để cập nhật`}
                  >
                    <AlertTriangle size={14} strokeWidth={2.2} aria-hidden="true" />
                    <span>Chưa đủ thông tin để tính dinh dưỡng — Cập nhật ngay</span>
                  </button>
                )}

                {/* Khối chỉ số dinh dưỡng cá nhân: tuổi (từ API), giới tính, mức độ vận động */}
                <div className="fam-nutrition-pills" aria-label="Thông tin dinh dưỡng cá nhân">
                  <span className={`fam-meta-pill${!hasAge ? ' is-missing' : ''}`}>
                    <Calendar size={12} strokeWidth={2.2} aria-hidden="true" />
                    {hasAge
                      ? `${m.age} tuổi${m.birth_year ? ` (${m.birth_year})` : ''}`
                      : 'Thiếu năm sinh'}
                  </span>
                  <span className={`fam-meta-pill${!sexLabel ? ' is-missing' : ''}`}>
                    <User size={12} strokeWidth={2.2} aria-hidden="true" />
                    {sexLabel || 'Thiếu giới tính'}
                  </span>
                  <span className="fam-meta-pill">
                    <Activity size={12} strokeWidth={2.2} aria-hidden="true" />
                    {activityLabel}
                  </span>
                </div>

                <div className="fam-field">
                  <small>Thích ăn</small>
                  <div className="tag-row">
                    {Array.isArray(m.likes) && m.likes.length > 0
                      ? m.likes.map(l => (
                          <span key={l} className="tag tag-like">
                            {l}
                          </span>
                        ))
                      : <em>Chưa ghi nhận</em>}
                  </div>
                </div>

                <div className="fam-field">
                  <small>Dị ứng / kiêng</small>
                  <div className="tag-row">
                    {Array.isArray(m.allergies) && m.allergies.length > 0
                      ? m.allergies.map(a => (
                          <span key={a} className="tag tag-danger">
                            {a}
                          </span>
                        ))
                      : <span className="tag tag-ok">Không có</span>}
                  </div>
                </div>

                {note && <p className="fam-note">💡 {note}</p>}

                <div className="fam-card-actions">
                  {confirmId === m.id ? (
                    <>
                      <span className="fam-confirm-text">Xóa {m.name}?</span>
                      <button type="button" className="mini-btn" onClick={() => setConfirmId(null)}>
                        Hủy
                      </button>
                      <button
                        type="button"
                        className="mini-btn danger"
                        onClick={() => {
                          setConfirmId(null)
                          onDelete(m)
                        }}
                      >
                        Xóa
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={`mini-btn${isIncomplete ? ' fam-btn-fix' : ''}`}
                        onClick={() => onEdit(m)}
                      >
                        <Pencil size={12} strokeWidth={2.2} aria-hidden="true" />
                        {isIncomplete ? 'Cập nhật ngay' : 'Sửa'}
                      </button>
                      <button
                        type="button"
                        className="mini-btn danger-soft"
                        onClick={() => setConfirmId(m.id)}
                      >
                        <Trash2 size={12} strokeWidth={2.2} aria-hidden="true" />
                        Xóa
                      </button>
                    </>
                  )}
                </div>
              </article>
            )
          })}

          <button type="button" className="fam-add-card" onClick={onAdd}>
            <span>
              <Plus size={20} strokeWidth={2.4} aria-hidden="true" />
            </span>
            Thêm thành viên
          </button>
        </div>
      )}
    </>
  )
}
