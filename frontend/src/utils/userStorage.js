/**
 * @file utils/userStorage.js
 * @description Tiện ích cô lập `localStorage` theo từng mã người dùng (`user_id`),
 * ngăn rò rỉ dữ liệu cục bộ (thông báo, lịch sử chat, thực đơn, sổ đi chợ, hồ sơ gia đình)
 * giữa các tài khoản khác nhau đăng nhập trên cùng một trình duyệt.
 */

/** Danh sách các khóa `localStorage` cũ dùng chung toàn trình duyệt cần dọn khi đăng xuất. */
const LEGACY_SHARED_KEYS = [
  'dm_notifications_v1',
  'dm_saved_recipe_ids_v1',
  'dm_saved_recipe_timestamps_v1',
  'dm_week_plan_ids_v1',
  'dm_week_plans_by_key_v1',
  'dm_fridge_items_v1',
  'dm_grocery_items_v1',
  'dm_grocery_checked_v1',
  'dm_active_shopping_list_id_v1',
  'dm_auto_add_to_fridge_v1',
  'dm_family_members_v1',
  'dm_family_meal_profile_v1',
  'dm_family_history_v1',
  'dm_family_meta_v1',
  'dm_kitchen_chat_history_v1',
  'dm_kitchen_chat_session_id_v1',
  'dm_kitchen_chat_welcome_dismissed_v1',
  'dm_account_settings_v2',
  'dm_cook_extra_dishes_v1',
  'dm_synced_past_meals_v1',
]

/**
 * Tiền tố các khóa dữ liệu phiên tạm theo người dùng cần dọn khi đăng xuất
 * (các dữ liệu đã đồng bộ từ Backend như giỏ đi chợ, tủ lạnh, hồ sơ gia đình, yêu thích, chat, thông báo).
 */
const EPHEMERAL_USER_PREFIXES = [
  'dm_notifications_',
  'dm_saved_recipe_',
  'dm_fridge_',
  'dm_grocery_',
  'dm_active_shopping_list_',
  'dm_auto_add_to_fridge_',
  'dm_kitchen_chat_',
]

/**
 * Các tiền tố dữ liệu cục bộ gắn riêng theo `user_id` được GIỮ LẠI sau khi đăng xuất
 * để khi chính tài khoản đó đăng nhập lại không bị mất thực đơn tuần, trường phụ hồ sơ gia đình (vai trò/mục tiêu/thích ăn),
 * món thêm vào bếp hay cài đặt cá nhân (tài khoản khác có `user_id` khác nên vẫn cô lập 100%).
 */
const PRESERVED_USER_PREFIXES = [
  'dm_week_plan',
  'dm_plan_servings_',
  'dm_family_',
  'dm_cook_extra_dishes_',
  'dm_synced_past_meals_',
  'dm_account_settings_',
]

/**
 * Tạo mã phạm vi lưu trữ ổn định cho người dùng hiện tại (`u_<id>` hoặc `'guest'`).
 *
 * @param {object | null | undefined} user - Đối tượng người dùng từ `AuthContext`.
 * @returns {string} Mã phạm vi cô lập (VD: `'u_42'` hoặc `'guest'`).
 */
export function getUserScopeId(user) {
  const rawId = user?.id ?? user?.user_id
  const numId = Number(rawId)
  if (Number.isInteger(numId) && numId > 0) {
    return `u_${numId}`
  }
  const email = String(user?.email || '').trim().toLowerCase()
  if (email) {
    return `u_${email}`
  }
  return 'guest'
}

/**
 * Ghép khóa `localStorage` gắn kèm phạm vi tài khoản (`<baseKey>:<scopeId>`).
 *
 * @param {string} baseKey - Tên khóa gốc (VD: `'dm_notifications_v1'`).
 * @param {object | string | null | undefined} userOrScope - Đối tượng `user` hoặc chuỗi `scopeId`.
 * @returns {string} Khóa đầy đủ đã cô lập theo người dùng.
 */
export function getScopedStorageKey(baseKey, userOrScope) {
  const scope = typeof userOrScope === 'string' && userOrScope
    ? userOrScope
    : getUserScopeId(userOrScope)
  return `${baseKey}:${scope}`
}

/**
 * Dọn sạch dữ liệu phiên tạm của tài khoản khi đăng xuất cùng toàn bộ khóa dùng chung cũ và khóa `:guest`.
 * Giữ lại các khóa cục bộ gắn riêng theo `u_<user_id>` như thực đơn tuần (`dm_week_plan*`) để khi người dùng
 * đăng nhập lại đúng tài khoản vẫn còn nguyên thực đơn đã lên (vẫn cô lập hoàn toàn với tài khoản khác).
 *
 * @param {object | string | null | undefined} [userOrScope] - Tài khoản vừa đăng xuất.
 */
export function clearUserScopedStorage(userOrScope) {
  if (typeof localStorage === 'undefined') return
  const scopeSuffix = userOrScope
    ? `:${typeof userOrScope === 'string' ? userOrScope : getUserScopeId(userOrScope)}`
    : null

  try {
    // 1. Gỡ bỏ toàn bộ khóa dùng chung đời cũ (không gắn user_id)
    LEGACY_SHARED_KEYS.forEach(key => {
      localStorage.removeItem(key)
    })

    // 2. Gỡ bỏ các khóa phiên tạm của tài khoản vừa đăng xuất và toàn bộ khóa `:guest`
    const keysToDelete = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (!k) continue
      const isGuestKey = k.endsWith(':guest')
      const isEphemeral = EPHEMERAL_USER_PREFIXES.some(prefix => k.startsWith(prefix))
      const isPreserved = PRESERVED_USER_PREFIXES.some(prefix => k.startsWith(prefix))

      if (isGuestKey && (isEphemeral || isPreserved)) {
        keysToDelete.push(k)
        continue
      }
      if (isEphemeral && (!scopeSuffix || k.endsWith(scopeSuffix))) {
        keysToDelete.push(k)
      }
    }
    keysToDelete.forEach(k => localStorage.removeItem(k))
  } catch {
    // Bỏ qua nếu trình duyệt chặn quyền truy cập localStorage
  }
}
