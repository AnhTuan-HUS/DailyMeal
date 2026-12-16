<div align="center">

<img src="docs/assets/banner.svg" alt="DailyMeal Banner" width="100%" />

<br/><br/>

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI_0.115+-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/Frontend-React_19_+_Vite_8-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TailwindCSS](https://img.shields.io/badge/UI-TailwindCSS_v4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL_16-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Cache-Redis_7-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![Google Gemini](https://img.shields.io/badge/AI-Google_Gemini-8E75C2?style=for-the-badge&logo=google-gemini&logoColor=white)](https://ai.google.dev/)
[![Docker](https://img.shields.io/badge/Deploy-Docker_Compose-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)

<br/>

[🎯 Tổng quan](#-tổng-quan-dự-án) •
[✨ Tính năng](#-4-phân-hệ-chức-năng-cốt-lõi) •
[🏗️ Kiến trúc](#-kiến-trúc-hệ-thống) •
[🧰 Công nghệ](#-công-nghệ-sử-dụng) •
[🔌 API](#-tổng-quan-backend-api) •
[🚀 Khởi chạy](#-hướng-dẫn-khởi-chạy-nhanh) •
[🧪 Kiểm thử](#-kiểm-thử) •
[📚 Tài liệu](#-tài-liệu-dự-án)

</div>

---

## 🎯 Tổng quan dự án

**DailyMeal** là nền tảng Web App đồng hành trọn chu trình bữa cơm gia đình Việt — giải quyết dứt điểm câu hỏi *"Hôm nay ăn gì?"* bằng dữ liệu ẩm thực chuẩn hóa, thuật toán cân bằng mâm cơm và trí tuệ nhân tạo **Google Gemini**.

```mermaid
flowchart LR
    S1["🧭 Quyết định<br/>< 30 giây"] --> S2["🛒 Đi chợ<br/>4 quầy chợ Việt"]
    S2 --> S3["🔪 Sơ chế<br/>Mise en place"]
    S3 --> S4["🍳 Nấu song song<br/>2 bếp (25–30p)"]
    S4 --> S5["❤️ Khẩu vị<br/>1 mâm – Nhiều nhánh"]

    style S1 fill:#FFF7ED,stroke:#F97316,stroke-width:2px,color:#9A3412
    style S2 fill:#ECFDF5,stroke:#10B981,stroke-width:2px,color:#065F46
    style S3 fill:#EFF6FF,stroke:#3B82F6,stroke-width:2px,color:#1E40AF
    style S4 fill:#FEF3C7,stroke:#F59E0B,stroke-width:2px,color:#92400E
    style S5 fill:#FDF2F8,stroke:#EC4899,stroke-width:2px,color:#9D174D
```

> | Vấn đề thực tiễn | Giải pháp của DailyMeal |
> |---|---|
> | 😵 **Quá tải quyết định** — mất 15–30 phút vẫn chưa chốt được món | Gợi ý ngay **3 combo mâm cơm Việt** phù hợp ngữ cảnh trong **< 30 giây** |
> | 🍽️ **Món lẻ khó phối hợp** — dễ ngán, lệch dinh dưỡng | Ghép chuẩn cấu trúc **Món mặn + Món canh + Món rau**, chống lặp món |
> | 🥬 **Lãng phí thực phẩm & đi chợ lộn xộn** | Gom nguyên liệu theo **4 quầy chợ Việt** & **Cứu tủ lạnh** bằng Gemini AI |
> | ⏱️ **Nấu tuần tự > 60 phút**, món trước nguội trước khi ăn | Điều phối **timeline song song 2 bếp** rút gọn còn **25–30 phút** |
> | 👨‍👩‍👧‍👦 **Xung đột khẩu vị đa thế hệ** (trẻ nhỏ, người già, người lớn) | Chỉ dẫn **trích nhánh gia vị** ngay trên cùng một quy trình nấu |

---

## ✨ 4 Phân hệ chức năng cốt lõi

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🧭 1. Decision Flow</h3>
      <sub><b>Khám phá & Ra quyết định siêu tốc</b></sub>
      <ul>
        <li>Bộ lọc nhanh theo thời gian, ngân sách, số người ăn.</li>
        <li>Gợi ý ngay <b>3 combo mâm cơm Việt</b> cân bằng dinh dưỡng.</li>
        <li>Đổi món 1 chạm giữ cấu trúc & giải cứu phân vân (<i>Mood Pivot</i>).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🛒 2. Smart Grocery & Rescue Fridge</h3>
      <sub><b>Đi chợ thông minh & Cứu tủ lạnh</b></sub>
      <ul>
        <li>Tự động gộp định lượng nguyên liệu của cả mâm cơm.</li>
        <li>Phân loại theo <b>4 quầy chợ Việt</b> (Thịt cá, Rau củ, Gia vị, Đồ khô).</li>
        <li>Tích hợp <b>Gemini AI</b> gợi ý món tận dụng thực phẩm sắp hết hạn.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🍳 3. Parallel Cooking Assistant</h3>
      <sub><b>Điều phối vào bếp song song</b></sub>
      <ul>
        <li>Tách bạch khâu <b>Sơ chế (Mise en place)</b> & <b>Nấu 2 bếp song song</b>.</li>
        <li>Chế độ rảnh tay (<i>Hands-free</i>) chữ lớn, đếm giờ đa bếp.</li>
        <li>Cẩm nang <b>cứu món khẩn cấp</b> (quá mặn, quá cay, khê đáy).</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>❤️ 4. Personalization & Nutrition</h3>
      <sub><b>Khẩu vị gia đình & Dinh dưỡng</b></sub>
      <ul>
        <li>Hồ sơ ăn uống từng thành viên (dị ứng, kiêng kỵ, mức ăn cay).</li>
        <li>Mô hình <b>"Một mâm – Nhiều nhánh"</b> cho trẻ em & người lớn tuổi.</li>
        <li>Ước tính dinh dưỡng (Kcal, Đạm, Béo, Carb) & cảnh báo Natri/Đường.</li>
      </ul>
    </td>
  </tr>
</table>

---

## 🏗️ Kiến trúc hệ thống

Hệ thống vận hành trên **5 container Docker Compose**; Backend tổ chức theo **kiến trúc 3 tầng (`Endpoints → Services → Repositories`)**:

```mermaid
flowchart TB
    subgraph Client["💻 Client Tier"]
        Browser["👤 Trình duyệt Web<br/>(Desktop / Mobile Responsive)"]
    end

    subgraph Web["🌐 Frontend Tier"]
        FE["React 19 + Vite 8 + Tailwind v4<br/>Nginx Alpine (:13000)"]
    end

    subgraph App["⚙️ Backend Tier — FastAPI (:18000)"]
        direction LR
        EP["Endpoints<br/>(Routers + Pydantic v2)"] --> SV["Services<br/>(Business Logic + JWT)"] --> RP["Repositories<br/>(SQLAlchemy 2.0 Async)"]
    end

    subgraph Data["🗄️ Data & Cache Tier"]
        DB[("PostgreSQL 16<br/>(:15432)")]
        RD[("Redis 7<br/>Blacklist & OTP (:16379)")]
        RI["Redis Insight GUI<br/>(:15540)"]
    end

    subgraph Ext["☁️ External Services"]
        AI["🤖 Google Gemini API<br/>(google-genai)"]
        MAIL["📧 SMTPS Server<br/>(Gửi mã OTP)"]
    end

    Browser --> FE
    FE -->|"/api/v1/*"| EP
    RP -->|"asyncpg pool"| DB
    SV -->|"redis.asyncio"| RD
    RI -.->|"Quản trị trực quan"| RD
    SV -->|"HTTPS"| AI
    SV -->|"SMTPS 465"| MAIL

    classDef client fill:#F8FAFC,stroke:#64748B,stroke-width:1.5px,color:#0F172A
    classDef web fill:#E0F2FE,stroke:#0284C7,stroke-width:1.5px,color:#0C4A6E
    classDef app fill:#CCFBF1,stroke:#0D9488,stroke-width:1.5px,color:#134E4A
    classDef data fill:#FEF3C7,stroke:#D97706,stroke-width:1.5px,color:#78350F
    classDef ext fill:#F3E8FF,stroke:#9333EA,stroke-width:1.5px,color:#581C87

    class Browser client
    class FE web
    class EP,SV,RP app
    class DB,RD,RI data
    class AI,MAIL ext
```

---

## 🧰 Công nghệ sử dụng

| Tầng | Công nghệ & Thư viện |
|---|---|
| **Frontend** | `React 19.2`, `Vite 8.3`, `Tailwind CSS v4`, `Lucide React`, `Canvas-Confetti`, `Oxlint` |
| **Backend** | `Python 3.11`, `FastAPI 0.115+`, `Uvicorn`, `SQLAlchemy 2.0 (Asyncio)`, `asyncpg`, `Pydantic v2`, `PyJWT` |
| **Database & Cache** | `PostgreSQL 16` (`pg_trgm`, `uuid-ossp`), `Redis 7`, `Redis Insight`, `Alembic` |
| **AI & Dịch vụ ngoài** | `Google Gemini API (google-genai)`, `SMTPS (Email OTP)` |
| **DevOps & Testing** | `Docker`, `Docker Compose`, `Nginx Alpine`, `Pytest`, `Pytest-Asyncio`, `HTTPX` |

---

## 🔌 Tổng quan Backend API

Tài liệu tương tác OpenAPI được sinh tự động tại [`/docs`](http://localhost:18000/docs) (Swagger UI) và [`/redoc`](http://localhost:18000/redoc).

| Phân hệ | Prefix | Chức năng chính | Trạng thái |
|---|---|---|:---:|
| **Xác thực** | `/api/v1/auth` | Đăng ký, đăng nhập JWT, đăng xuất (Redis blacklist), quên/đặt lại mật khẩu 3 bước qua OTP | ✅ Hoàn thiện |
| **Người dùng** | `/api/v1/users` | Xem & cập nhật hồ sơ cá nhân, đổi mật khẩu, Admin gán vai trò cho tài khoản | ✅ Hoàn thiện |
| **Vai trò (RBAC)** | `/api/v1/roles` | CRUD vai trò, xóa mềm & `rollback`, xem / gán đồng loạt / gỡ quyền hạn của vai trò | ✅ Hoàn thiện |
| **Quyền hạn (RBAC)** | `/api/v1/permissions` | CRUD mã quyền hạn, xóa mềm & `rollback` | ✅ Hoàn thiện |
| **Loại món ăn** | `/api/v1/dish-types` | Tra cứu danh mục loại món ăn | ✅ Hoàn thiện |
| **Nguyên liệu** | `/api/v1/ingredients` | CRUD danh mục nguyên liệu chuẩn kèm chỉ số dinh dưỡng, tìm kiếm & phân trang | ✅ Hoàn thiện |
| **Công thức** | `/api/v1/recipes` | CRUD công thức món ăn kèm định lượng nguyên liệu & các bước nấu, lọc đa tiêu chí | ✅ Hoàn thiện |
| **Hồ sơ ăn uống** | `/api/v1/eating-profiles` | Quản lý hồ sơ khẩu vị & dị ứng thành viên gia đình | 🚧 Đang phát triển |
| **Tủ lạnh** | `/api/v1/available-ingredients` | Quản lý thực phẩm sẵn có & hạn sử dụng | 🚧 Đang phát triển |
| **Đi chợ** | `/api/v1/shopping-lists` | Danh sách đi chợ theo quầy & đồng bộ tủ lạnh | 🚧 Đang phát triển |
| **Gợi ý mâm cơm** | `/api/v1/recommendations` | Gợi ý món lẻ, tổ hợp combo 3 món & AI cứu tủ lạnh | 🚧 Đang phát triển |

---

## 📁 Cấu trúc thư mục

<details>
<summary><b>📂 Nhấn để mở xem cây thư mục chi tiết</b></summary>

```text
DailyMeal/
├── docker-compose.yml              # Khởi chạy 5 services: db, redis, redis-insight, backend, frontend
├── .env.example                    # Mẫu biến môi trường (DB, Redis, JWT, Gemini, SMTP)
├── README.md
│
├── backend/                        # FastAPI Backend (Kiến trúc 3 tầng)
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                 # Entrypoint, CORS, /health
│   │   ├── core/                   # config.py, database.py, redis.py, security.py
│   │   ├── models/                 # SQLAlchemy ORM models
│   │   ├── schemas/                # Pydantic v2 request/response DTOs
│   │   ├── repositories/           # Tầng truy vấn PostgreSQL (async)
│   │   ├── services/               # Tầng nghiệp vụ (user, role, permission, ingredient, recipe, redis, email)
│   │   └── api/v1/
│   │       ├── api.py              # Router tổng hợp v1
│   │       └── endpoints/          # auth, users, roles, permissions, dish_types, ingredients, recipes, ...
│   └── tests/                      # Bộ kiểm thử tích hợp & unit test (Pytest Asyncio)
│
├── frontend/                       # React 19 + Vite 8 + TailwindCSS v4
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│
├── database/                       # Schema, Migration & Seed Data PostgreSQL
│   ├── init.sql
│   ├── schema.sql
│   ├── migrations/
│   ├── seeds/
│   └── benchmarks/
│
└── docs/                           # Tài liệu phân tích, thiết kế & theo dõi đồ án
    ├── assets/banner.svg           # Banner SVG cho README
    ├── BAN_DANG_KY_DE_TAI.md
    ├── database_erd.md
    ├── workflow.md
    ├── task_tracking_sheet.md
    └── api_design/
```

</details>

---

## 🚀 Hướng dẫn khởi chạy nhanh

### Yêu cầu
- **Git**, **Docker** (≥ 24.0) và **Docker Compose** (≥ 2.20).

### 3 bước chạy toàn bộ hệ thống

```bash
# 1. Clone dự án
git clone https://github.com/AnhTuan-HUS/DailyMeal.git
cd DailyMeal

# 2. Tạo file biến môi trường (điền GEMINI_API_KEY và SMTP nếu dùng AI / gửi OTP email)
cp .env.example .env

# 3. Build & khởi chạy toàn bộ 5 container
docker compose up -d --build
```

### Địa chỉ các dịch vụ

| Dịch vụ | URL / Cổng | Mô tả |
|---|---|---|
| 🌐 **Frontend Web App** | [http://localhost:13000](http://localhost:13000) | Giao diện người dùng (Desktop & Mobile) |
| 🔌 **Backend API** | [http://localhost:18000](http://localhost:18000) | RESTful API gốc (`/health` kiểm tra trạng thái) |
| 📚 **Swagger UI** | [http://localhost:18000/docs](http://localhost:18000/docs) | Tài liệu & kiểm thử API tương tác |
| 📖 **ReDoc** | [http://localhost:18000/redoc](http://localhost:18000/redoc) | Tài liệu kỹ thuật OpenAPI |
| 🗄️ **PostgreSQL 16** | `localhost:15432` | Kết nối qua DBeaver / pgAdmin |
| ⚡ **Redis 7** | `localhost:16379` | Cache, Token Blacklist & OTP |
| 📊 **Redis Insight** | [http://localhost:15540](http://localhost:15540) | Giao diện Web GUI quản lý Redis |

---

## 🧪 Kiểm thử

```bash
# Chạy toàn bộ bộ kiểm thử Backend trong container
docker exec dailymeal-backend python -m pytest tests/ -v

# Xem log backend thời gian thực
docker compose logs -f backend

# Dừng toàn bộ hệ thống
docker compose down
```

---

## 📚 Tài liệu dự án

| Tài liệu | Nội dung |
|---|---|
| [BAN_DANG_KY_DE_TAI.md](docs/BAN_DANG_KY_DE_TAI.md) | Hồ sơ đăng ký đề tài, mục tiêu & phân công nhóm |
| [database_erd.md](docs/database_erd.md) | Thiết kế chi tiết CSDL quan hệ & sơ đồ ERD |
| [BAO_CAO_THIET_KE_API.md](docs/api_design/BAO_CAO_THIET_KE_API.md) | Đặc tả chi tiết hợp đồng RESTful API |
| [workflow.md](docs/workflow.md) | Đặc tả quy trình kỹ thuật & luồng xử lý hệ thống |
| [task_tracking_sheet.md](docs/task_tracking_sheet.md) | Bảng theo dõi tiến độ & tiêu chí nghiệm thu học phần |

---

## 👥 Thành viên thực hiện

| STT | Vai trò | Trách nhiệm chính |
|:---:|---|---|
| **1** | **Team Leader & Backend** | Kiến trúc hệ thống, quản lý tiến độ, xây dựng Auth / Users / RBAC, tích hợp Redis & CI/CD |
| **2** | **Backend & Database Engineer** | Thiết kế CSDL PostgreSQL, xây dựng API Danh mục (`Dish Types`, `Ingredients`, `Recipes`), tối ưu truy vấn & Benchmark |
| **3** | **Frontend Developer 1** | Giao diện Khám phá & Ra quyết định mâm cơm (`< 30s`), Đi chợ 4 quầy & Cứu tủ lạnh |
| **4** | **Frontend Developer 2 & DevOps** | Trợ lý vào bếp song song 2 bếp, chế độ rảnh tay, hồ sơ khẩu vị & triển khai hạ tầng |

---

<div align="center">
  <sub>Đồ án học phần <b>Cơ sở dữ liệu Web & Hệ thống thông tin (2026)</b> • Made with ❤️ for Vietnamese Family Meals</sub>
</div>
