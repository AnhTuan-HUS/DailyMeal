/**
 * @file services/eatingProfilesApi.js
 * @description Service quản lý Hồ sơ ăn uống / thành viên gia đình (`/api/v1/eating-profiles`).
 * Kết nối trọn bộ 5 endpoint của `backend/app/api/v1/endpoints/eating_profiles.py`.
 */
import { http } from './http'

function assertValidProfileId(profileId) {
  const id = Number(profileId)
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error('Mã hồ sơ ăn uống (profile_id) không hợp lệ.')
  }
  return id
}

export const RESTRICTION_TYPES = {
  ALLERGY: 'ALLERGY',
  CANNOT_EAT: 'CANNOT_EAT',
  DISLIKE: 'DISLIKE',
}

export const eatingProfilesApi = {
  /**
   * Lấy danh sách hồ sơ ăn uống của người dùng hiện tại (`GET /api/v1/eating-profiles`).
   */
  async list() {
    const data = await http('/eating-profiles')
    return Array.isArray(data) ? data : []
  },

  /**
   * Xem chi tiết một hồ sơ ăn uống (`GET /api/v1/eating-profiles/{profile_id}`).
   */
  get(profileId) {
    const id = assertValidProfileId(profileId)
    return http(`/eating-profiles/${id}`)
  },

  /**
   * Tạo hồ sơ ăn uống mới (`POST /api/v1/eating-profiles`).
   */
  create(payload) {
    return http('/eating-profiles', { method: 'POST', body: payload })
  },

  /**
   * Cập nhật hồ sơ ăn uống (`PUT /api/v1/eating-profiles/{profile_id}`).
   */
  update(profileId, payload) {
    const id = assertValidProfileId(profileId)
    return http(`/eating-profiles/${id}`, { method: 'PUT', body: payload })
  },

  /**
   * Xóa hồ sơ ăn uống (`DELETE /api/v1/eating-profiles/{profile_id}`).
   */
  remove(profileId) {
    const id = assertValidProfileId(profileId)
    return http(`/eating-profiles/${id}`, { method: 'DELETE' })
  },
}
