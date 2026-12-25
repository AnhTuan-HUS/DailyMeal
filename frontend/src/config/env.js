/**
 * @file config/env.js
 * @description Quản lý tập trung toàn bộ biến môi trường của ứng dụng Frontend.
 * Mọi module khác trong dự án bắt buộc đọc cấu hình qua file này thay vì gọi trực tiếp `import.meta.env`.
 */

/**
 * Đường dẫn gốc (Base URL) tới hệ thống Backend API v1.
 * - Môi trường Docker / Dev Proxy: mặc định là `/api/v1` (Nginx hoặc Vite tự proxy sang Backend cổng 8000/18000).
 * - Có thể ghi đè thông qua biến môi trường `VITE_API_BASE_URL` trong file `.env`.
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'
