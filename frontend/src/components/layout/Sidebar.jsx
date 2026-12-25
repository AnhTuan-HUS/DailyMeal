import { CalendarDays, ChefHat, Heart, Home, Search, ShoppingCart, Users } from 'lucide-react'
import BrandLogo from '@/components/common/BrandLogo'
import { useAuth } from '@/context/AuthContext'
import { getInitials } from '@/utils/user'

const NAV_ITEMS = [
  { page: 'home',     Icon: Home,         label: 'Trang chủ' },
  { page: 'recipes',  Icon: Search,       label: 'Khám phá món ăn' },
  { page: 'plan',     Icon: CalendarDays, label: 'Lên thực đơn' },
  { page: 'shopping', Icon: ShoppingCart, label: 'Đi chợ' },
  { page: 'cook',     Icon: ChefHat,      label: 'Vào bếp' },
  { page: 'family',   Icon: Users,        label: 'Gia đình' },
  { page: 'saved',    Icon: Heart,        label: 'Món đã lưu' },
]

export default function Sidebar({ activePage, onNavigate }) {
  const { user, isAuthenticated, openAuth } = useAuth()

  return (
    <aside className="sidebar">
      {/* Brand */}
      <div
        className="brand"
        role="button"
        tabIndex={0}
        aria-label="DailyMeal — Hôm nay ăn gì, về trang chủ"
        onClick={() => onNavigate('home')}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate('home') } }}
        style={{ cursor: 'pointer' }}
      >
        <BrandLogo size="sidebar" />
      </div>

      {/* Điều hướng chính */}
      <div className="nav-group">
        <div className="nav-label">Không gian của bạn</div>
        <nav className="nav" aria-label="Điều hướng chính">
          {NAV_ITEMS.map(({ page, Icon, label }) => (
            <button
              key={page + label}
              className={activePage === page ? 'active' : ''}
              onClick={() => onNavigate(page)}
            >
              <span className="ico" aria-hidden="true"><Icon size={18} strokeWidth={2} /></span>
              <span className="nav-text">{label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Thông tin User ở chân Sidebar */}
      {isAuthenticated ? (
        <div className="sidebar-footer">
          <div
            className={`sidebar-bottom ${activePage === 'profile' ? 'is-active' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => onNavigate('profile')}
            title="Bấm để mở hồ sơ cá nhân"
          >
            <div className="avatar">
              {user.avatarUrl ? <img src={user.avatarUrl} alt={user.fullName} className="avatar-img" /> : getInitials(user.fullName)}
            </div>
            <div className="user-info">
              <div className="user-name">{user.fullName}</div>
              <div className="user-role">Hồ sơ cá nhân</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="sidebar-footer">
          <div
            className="sidebar-bottom sidebar-guest"
            role="button"
            tabIndex={0}
            onClick={() => openAuth('login')}
            title="Bấm để đăng nhập hoặc đăng ký"
          >
            <div className="avatar">DM</div>
            <div className="user-info">
              <div className="user-name">Đăng nhập</div>
              <div className="user-role">Đồng bộ dữ liệu của bạn</div>
            </div>
            <span className="sidebar-user-arrow" aria-hidden="true">›</span>
          </div>
        </div>
      )}
    </aside>
  )
}