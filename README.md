
<div align="center">

# DailyMeal

**Nền tảng gợi ý mâm cơm gia đình Việt, đi chợ thông minh và trợ lý nấu ăn AI**

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI_0.115+-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/Frontend-React_19_+_Vite_8-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL_16-336791?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Cache-Redis_7-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)
[![Google Gemini](https://img.shields.io/badge/AI-Google_Gemini-8E75C2?style=flat-square&logo=google-gemini&logoColor=white)](https://ai.google.dev/)
[![Docker](https://img.shields.io/badge/Deploy-Docker_Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)

</div>



---

## Giới thiệu

**DailyMeal** là ứng dụng Web hỗ trợ trọn chu trình bữa cơm gia đình Việt — từ gợi ý mâm cơm cân bằng theo cấu trúc **Món mặn – Món canh – Món rau**, quản lý hồ sơ khẩu vị và dị ứng từng thành viên, gom danh sách đi chợ theo quầy, hướng dẫn nấu ăn từng bước trực quan cho tới tư vấn thực đơn qua **Google Gemini AI**.

---

## Tính năng chính

- **Gợi ý mâm cơm & Đổi món**: Giải quyết nhanh câu hỏi *"hôm nay ăn gì?"* bằng cách gợi ý mâm cơm gia đình cân bằng (**Mặn – Canh – Rau**) theo thời gian nấu, ngân sách, số người ăn và cho phép đổi lẻ từng món theo ý muốn.
- **Đi chợ thông minh & Quản lý tủ lạnh**: Giúp tránh mua thừa và hạn chế lãng phí thực phẩm nhờ đối chiếu nguyên liệu sẵn có ở nhà, tự động liệt kê đồ cần mua và chia sẵn theo từng quầy chợ.
- **Hướng dẫn nấu ăn từng bước**: Hỗ trợ vào bếp dễ dàng với danh sách nguyên liệu theo đúng khẩu phần và các bước sơ chế, chế biến rõ ràng.
- **Hồ sơ ăn uống gia đình**: Đảm bảo bữa ăn phù hợp và an toàn cho mọi thành viên nhờ lưu sẵn khẩu vị, nhu cầu dinh dưỡng và tự động tránh các món gây dị ứng hoặc không ăn được.
- **Trợ lý bếp thông minh**: Hỗ trợ giải đáp mẹo nấu nướng, tư vấn thực đơn và gợi ý thay thế nguyên liệu linh hoạt theo khẩu vị của gia đình.
- **Kho công thức, Món yêu thích & Thống kê bữa ăn**: Giúp tìm kiếm món mới, lưu lại các món tủ để nấu lại nhanh và theo dõi dinh dưỡng, chi phí các bữa cơm hằng ngày.

---

## Công nghệ sử dụng

| Tầng | Công nghệ & Thư viện |
|---|---|
| **Frontend** | `React 19.2`, `Vite 8.3`, `Tailwind CSS v4.3`, `Lucide React`, `Oxlint` |
| **Backend** | `Python 3.11`, `FastAPI 0.115+`, `SQLAlchemy 2.0 (Asyncio)`, `asyncpg`, `Pydantic v2`, `PyJWT` |
| **Database & Cache** | `PostgreSQL 16`, `Redis 7`, `Redis Insight`, `Qdrant`, `Alembic` |
| **AI & DevOps** | `Google Gemini API`, `Qdrant RAG`, `SMTPS (Email OTP)`, `Docker Compose`, `Nginx Alpine`, `Pytest` |

---

## Hướng dẫn khởi chạy dự án

Yêu cầu: **Git**, **Docker** (≥ 24.0) và **Docker Compose** (≥ 2.20).

```bash
# 1. Clone dự án
git clone https://github.com/AnhTuan-HUS/DailyMeal.git
cd DailyMeal

# 2. Tạo file biến môi trường (cấu hình GEMINI_API_KEY và SMTP nếu dùng AI / gửi OTP)
cp .env.example .env

# 3. Build và khởi chạy toàn bộ 6 container
docker compose up -d --build
```

| Dịch vụ | Địa chỉ |
|---|---|
| **Frontend Web App** | [http://localhost:13000](http://localhost:13000) |
| **Backend API** | [http://localhost:18000](http://localhost:18000) |
| **Swagger UI** | [http://localhost:18000/docs](http://localhost:18000/docs) |
| **PostgreSQL 16** | `localhost:15432` |
| **Redis 7** | `localhost:16379` |
| **Redis Insight** | [http://localhost:15540](http://localhost:15540) |
| **Qdrant Vector DB** | [http://localhost:16333](http://localhost:16333) |

---

## Kiểm thử

```bash
# Chạy kiểm thử Backend trong container
docker exec dailymeal-backend python -m pytest tests/ -v

# Kiểm tra lint và build Frontend
cd frontend && npm run lint && npm run build
```

---

## Thành viên thực hiện

| STT | Thành viên | GitHub | Vai trò | Trách nhiệm chính |
|:---:|---|---|---|---|
| **1** | **Nguyễn Anh Tuấn** | [`@AnhTuan-HUS`](https://github.com/AnhTuan-HUS) | **Team Leader, Backend & DevOps** | Kiến trúc hệ thống, quản lý tiến độ, phát triển Backend API, tích hợp AI & triển khai hạ tầng |
| **2** | **Đặng Quốc Tuấn** | [`@Hydrangea-2101`](https://github.com/Hydrangea-2101) | **Backend & Database Engineer** | Thiết kế cơ sở dữ liệu PostgreSQL, phát triển Backend API & tối ưu truy vấn |
| **3** | **Trần Đình Anh Tuấn** | [`@TuanTran218`](https://github.com/TuanTran218) | **Frontend Developer 1** | Phát triển giao diện người dùng, trang khám phá công thức, thực đơn & danh sách đi chợ |
| **4** | **Phạm Anh Tuấn** | [`@phamnguyenanhtuan79000206-cmyk`](https://github.com/phamnguyenanhtuan79000206-cmyk) | **Frontend Developer 2** | Phát triển giao diện xác thực, trang quản trị, hồ sơ cá nhân & kết nối API |

---

<div align="center">
  <sub>Đồ án học phần <b>Cơ sở dữ liệu Web & Hệ thống thông tin (2026)</b> · DailyMeal</sub>
</div>
