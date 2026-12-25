/**
 * @file services/reportsApi.js
 * @description Service Báo cáo thống kê dinh dưỡng và chi phí từ lịch sử bữa ăn (`GET /api/v1/reports/nutrition`).
 */
import { http } from './http'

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
   *   average_daily_nutrition: Record<string, number>,
   *   daily_breakdown: Array,
   *   protein_distribution: Array,
   * }>}
   */
  getNutritionReport(params = {}) {
    const days = Math.min(90, Math.max(1, Number(params.days) || 30))
    const person_count = Math.min(20, Math.max(1, Number(params.person_count) || 1))
    return http('/reports/nutrition', {
      params: { days, person_count },
    })
  },
}
