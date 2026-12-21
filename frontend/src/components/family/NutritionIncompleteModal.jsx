/**
 * @file components/family/NutritionIncompleteModal.jsx
 * @description Modal nhắc người dùng bổ sung năm sinh / giới tính cho các hồ sơ cũ
 * khi bấm gợi ý mâm cơm hoặc tính toán dinh dưỡng trên DailyMeal.
 */
import { useEffect } from 'react'
import { AlertTriangle, ArrowRight, Pencil, X } from 'lucide-react'
import { roleOf } from '../../utils/family'
import { getMissingNutritionLabels } from '@/services/eatingProfilesApi'

/**
 * Hiển thị danh sách thành viên chưa đủ thông tin dinh dưỡng và cho phép cập nhật ngay
 * hoặc tiếp tục tạo gợi ý tạm thời.
 *
 * Đầu vào:
 *   incompleteMembers (Array<object>): Danh sách hồ sơ thiếu `birth_year` hoặc `sex`.
 *   onClose (Function): Đóng modal.
 *   onSelectMember (Function): Mở `MemberModal` để cập nhật ngay cho thành viên được chọn.
 *   onContinueAnyway (Function, optional): Tiếp tục gợi ý tạm theo mức dự phòng.
 * Đầu ra:
 *   JSX.Element
 */
export default function NutritionIncompleteModal({
  incompleteMembers,
  onClose,
  onSelectMember,
  onContinueAnyway,
}) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="modal-backdrop"
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <div
        className="modal modal-nutrition-warn"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nutrition-warn-title"
      >
        <div className="modal-head">
          <div className="nutrition-warn-head-title">
            <span className="nutrition-warn-ico" aria-hidden="true">
              <AlertTriangle size={20} strokeWidth={2.2} />
            </span>
            <div>
              <h3 id="nutrition-warn-title">Chưa đủ thông tin để tính dinh dưỡng</h3>
              <p>
                DailyMeal cần <strong>Năm sinh</strong>, <strong>Giới tính</strong> và{' '}
                <strong>Mức độ vận động</strong> của từng thành viên để gợi ý mâm cơm chuẩn năng lượng (kcal) và vi chất.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={onClose}
            aria-label="Đóng thông báo"
          >
            <X size={16} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        <div className="nutrition-warn-list" role="list">
          {incompleteMembers.map(member => {
            const role = roleOf(member.role)
            const missingText = getMissingNutritionLabels(member).join(', ')
            return (
              <div key={member.id} className="nutrition-warn-row" role="listitem">
                <div className="nutrition-warn-avatar" aria-hidden="true">
                  {role.emoji}
                </div>
                <div className="nutrition-warn-info">
                  <strong>{member.name}</strong>
                  <small>Đang thiếu: {missingText}</small>
                </div>
                <button
                  type="button"
                  className="mini-btn fam-btn-fix"
                  onClick={() => onSelectMember(member)}
                >
                  <Pencil size={12} strokeWidth={2.2} aria-hidden="true" />
                  Cập nhật ngay
                </button>
              </div>
            )
          })}
        </div>

        <div className="modal-actions">
          {onContinueAnyway && (
            <button type="button" className="btn-ghost" onClick={onContinueAnyway}>
              Tiếp tục gợi ý tạm
            </button>
          )}
          <button
            type="button"
            className="primary"
            onClick={() => incompleteMembers[0] && onSelectMember(incompleteMembers[0])}
          >
            Cập nhật ngay
            <ArrowRight size={15} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}
