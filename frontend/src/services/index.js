/**
 * @file services/index.js
 * @description Barrel file xuất tập trung toàn bộ tầng Service giao tiếp với Backend FastAPI.
 * Mỗi phân hệ nghiệp vụ được tách thành module độc lập để dễ bảo trì, kiểm thử và mở rộng:
 *   - `healthApi.js`: Kiểm tra trạng thái máy chủ (`/health`)
 *   - `authApi.js`: Xác thực JWT, hồ sơ cá nhân & khôi phục mật khẩu OTP (`/api/v1/auth/*`, `/api/v1/users/me*`)
 *   - `rbacApi.js`: Quản trị Vai trò, Quyền hạn & gán vai trò tài khoản (`/api/v1/roles/*`, `/api/v1/permissions/*`, `/api/v1/users/{id}/role`)
 *   - `ingredientsApi.js`: Danh mục nguyên liệu & dinh dưỡng (`/api/v1/ingredients/*`)
 *   - `recipesApi.js`: Công thức món ăn & danh mục loại món (`/api/v1/recipes/*`, `/api/v1/dish-types`)
 *   - `eatingProfilesApi.js`: Hồ sơ ăn uống & khẩu vị thành viên gia đình (`/api/v1/eating-profiles/*`)
 */

export { healthApi } from './healthApi'

export {
  authApi,
  ROLES,
  ROLE_LABELS,
  LOCKED_ADMIN_PERMS,
  PASSWORD_HINT,
  PASSWORD_REGEX,
  validateStrongPassword,
} from './authApi'

export {
  rolesApi,
  permissionsApi,
  userRolesApi,
  validateRoleName,
  validatePermissionName,
  isProtectedRole,
  SYSTEM_PROTECTED_ROLES,
} from './rbacApi'

export { ingredientsApi } from './ingredientsApi'

export {
  eatingProfilesApi,
  RESTRICTION_TYPES,
  MIN_BIRTH_YEAR,
  SEX_VALUES,
  ACTIVITY_LEVEL_VALUES,
  DEFAULT_ACTIVITY_LEVEL,
  SEX_OPTIONS,
  ACTIVITY_LEVEL_OPTIONS,
  getCurrentYear,
  computeAgeFromBirthYear,
  validateNutritionFields,
  isProfileMissingNutrition,
  isSelfProfile,
  getMissingNutritionLabels,
  getSexLabel,
  getActivityLevelOption,
  getActivityLevelLabel,
  normalizeEatingProfile,
  buildEatingProfileCreatePayload,
  buildEatingProfileUpdatePayload,
  loadMockEatingProfiles,
  saveMockEatingProfiles,
} from './eatingProfilesApi'

export {
  recipesApi,
  dishTypesApi,
  normalizeRecipe,
  normalizeDishType,
  validateDishTypeName,
  DISH_TYPE_VI_LABELS,
  DISH_TYPE_TO_UI_GROUP,
  COOKING_METHODS,
} from './recipesApi'
