/**
 * @file services/reportsApi.js
 * @description Service Báo cáo thống kê dinh dưỡng và chi phí từ lịch sử bữa ăn (`GET /api/v1/reports/nutrition`).
 */
import { http } from './http'

/**
 * Chuẩn hóa đối tượng chỉ số dinh dưỡng từ Backend (`kcal`, `protein`, `carb`, `fat`),
 * đồng thời giữ fallback đọc tương thích nếu dữ liệu cũ dùng `calories` / `carbs`.
 *
 * @param {Record<string, number>|null|undefined} raw - Đối tượng dinh dưỡng thô từ API.
 * @returns {{ kcal: number, protein: number, carb: number, fat: number }}
 */
function normalizeNutritionMap(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  return {
    kcal: Number(src.kcal ?? src.calories ?? 0) || 0,
    protein: Number(src.protein ?? 0) || 0,
    carb: Number(src.carb ?? src.carbs ?? 0) || 0,
    fat: Number(src.fat ?? 0) || 0,
  }
}

export const reportsApi = {
  /**
   * Lấy báo cáo thống kê dinh dưỡng, chi phí ước tính theo ngày và phân bổ nhóm đạm trong N ngày gần nhất
   * (`GET /api/v1/reports/nutrition`).
   *
   * @param {{ days?: number, person_count?: number }} [params]
   * @returns {Promise<{
   *   days: number,
   *   person_count: number,
   *   total_meals: number,
   *   total_recipes: number,
   *   total_estimated_cost: number,
   *   average_daily_cost: number,
   *   average_daily_nutrition: { kcal: number, protein: number, carb: number, fat: number },
   *   daily_breakdown: Array,
   *   protein_distribution: Array,
   * }>}
   */
  async getNutritionReport(params = {}) {
    const days = Math.min(90, Math.max(1, Number(params.days) || 30))
    const person_count = Math.min(20, Math.max(1, Number(params.person_count) || 1))
    const data = await http('/reports/nutrition', {
      params: { days, person_count },
    })
    if (!data || typeof data !== 'object') return data

    // Đồng bộ cấu trúc dinh dưỡng để UI luôn nhận đúng key `kcal` và `carb`
    return {
      ...data,
      average_daily_nutrition: normalizeNutritionMap(data.average_daily_nutrition),
      daily_breakdown: Array.isArray(data.daily_breakdown)
        ? data.daily_breakdown.map(day => ({
            ...day,
            nutrition: normalizeNutritionMap(day?.nutrition),
          }))
        : [],
    }
  },
}
