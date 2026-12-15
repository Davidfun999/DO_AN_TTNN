import { useState } from 'react';
import { isAdminUser, isStaffUser } from '@/utils/authz';

export default function StoreHeader({ currentUser, onNavigatePage, cartCount = 0 }) {
  const [keyword, setKeyword] = useState('');
  const adminAllowed = isAdminUser(currentUser);
  const staffOnly = isStaffUser(currentUser);

  function handleSearch(event) {
    event.preventDefault();
    onNavigatePage('shop', { q: keyword.trim() });
  }

  return (
    <header className="ivy-header">
      <div className="ivy-container ivy-header-inner">
        <div className="ivy-header-left">
          <button type="button" className="ivy-logo" onClick={() => onNavigatePage('home')} aria-label="CLOTHES trang chủ">
            <span className="ivy-logo-main">CLOTHES</span>
            <span className="ivy-logo-sub">moda</span>
          </button>
          <button type="button" className="ivy-nav-link" onClick={() => onNavigatePage('shop')}>
            SẢN PHẨM
          </button>
        </div>

        <div className="ivy-header-right">
          {adminAllowed && (
            <button type="button" className="ivy-nav-link ivy-nav-admin" onClick={() => onNavigatePage('admin')}>
              {staffOnly ? 'DUYỆT ĐƠN' : 'QUẢN TRỊ'}
            </button>
          )}

          <form className="ivy-search" onSubmit={handleSearch}>
            <i className="bi bi-search" />
            <input
              type="search"
              aria-label="Tìm kiếm sản phẩm"
              placeholder="TÌM KIẾM SẢN PHẨM"
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
            />
          </form>

          <button
            type="button"
            className="ivy-icon-btn"
            title="Hỗ trợ khách hàng"
            aria-label="Hỗ trợ khách hàng"
            onClick={() => onNavigatePage('home')}
          >
            <i className="bi bi-headset" />
          </button>

          <button
            type="button"
            className={`ivy-icon-btn ${currentUser ? 'ivy-icon-btn-active' : ''}`}
            title={currentUser ? `Tài khoản: ${currentUser.HoTen}` : 'Đăng nhập / Đăng ký'}
            aria-label={currentUser ? `Tài khoản: ${currentUser.HoTen}` : 'Đăng nhập / Đăng ký'}
            onClick={() => onNavigatePage(currentUser ? 'account' : 'login')}
          >
            <i className="bi bi-person" />
            {currentUser && <span className="ivy-user-dot" />}
          </button>

          <button
            type="button"
            className="ivy-icon-btn ivy-bag-btn"
            title="Giỏ hàng"
            aria-label="Giỏ hàng"
            onClick={() => onNavigatePage('cart')}
          >
            <i className="bi bi-bag" />
            <span className="ivy-bag-count">{cartCount}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
