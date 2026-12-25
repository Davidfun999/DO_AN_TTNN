import { useEffect, useState } from 'react';
import { getCart, getCurrentUser, logoutAccount } from '@customer/services/customerApi';
import { canAccessCustomerPage, readCustomerToken, writeCustomerToken } from '@customer/utils/customerAuth';
import StoreHeader from '@customer/components/StoreHeader';
import HomePage from '@customer/pages/HomePage';
import ShopPage from '@customer/pages/ShopPage';
import StoreProductPage from '@customer/pages/StoreProductPage';
import CartPage from '@customer/pages/CartPage';
import CheckoutPage from '@customer/pages/CheckoutPage';
import OrdersPage from '@customer/pages/OrdersPage';
import AuthPage from '@customer/pages/AuthPage';

const VALID_PAGES = new Set(['home', 'shop', 'product', 'cart', 'checkout', 'orders', 'login', 'register', 'account']);

function readHashRoute() {
  if (typeof window === 'undefined') return { page: 'home', params: {} };
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const head = (segments[0] || 'home').toLowerCase();
  const windowQuery = new URLSearchParams(window.location.search || '');
  const hashQuery = new URLSearchParams(queryPart || '');
  const getParam = key => hashQuery.get(key) || windowQuery.get(key);
  if (head === 'product' && /^\d+$/.test(segments[1] || '')) {
    return { page: 'product', params: { productId: Number(segments[1]) } };
  }
  const page = VALID_PAGES.has(head) && head !== 'product' ? head : 'home';
  const params = {};
  if (getParam('q')) params.q = getParam('q');
  if (getParam('categoryId')) params.categoryId = getParam('categoryId');
  if (getParam('created')) params.created = getParam('created');
  return { page, params };
}

function hashForRoute(target, params = {}) {
  if (target === 'product' && params.productId) return `#/product/${params.productId}`;
  if (target === 'shop') {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.categoryId) search.set('categoryId', String(params.categoryId));
    return `#/shop${search.toString() ? `?${search}` : ''}`;
  }
  if (target === 'orders' && params.created) {
    const search = new URLSearchParams();
    search.set('created', params.created);
    return `#/orders?${search}`;
  }
  return target === 'home' ? '#/' : `#/${target}`;
}

function CustomerAccessGuard({ access, currentUser, cartCount, onNavigatePage }) {
  return (
    <div className="ivy-page">
      <StoreHeader currentUser={currentUser} cartCount={cartCount} onNavigatePage={onNavigatePage} />
      <div className="guard-shell">
        <div className="guard-card">
          <div className="guard-icon"><i className="bi bi-lock" /></div>
          <div className="eyebrow">YÊU CẦU ĐĂNG NHẬP</div>
          <h1>Vui lòng đăng nhập để tiếp tục</h1>
          <p>{access.message}</p>
          <div className="guard-actions">
            <button type="button" className="ivy-btn-outline" onClick={() => onNavigatePage('home')}>
              Về trang chủ
            </button>
            <button type="button" className="ivy-btn-dark" onClick={() => onNavigatePage('login')}>
              ĐĂNG NHẬP
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CustomerApp() {
  const [route, setRoute] = useState(readHashRoute);
  const [authToken, setAuthToken] = useState(readCustomerToken);
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(() => Boolean(readCustomerToken()));
  const [cartCount, setCartCount] = useState(0);
  const page = route.page;

  useEffect(() => {
    const onHashChange = () => setRoute(readHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    getCart(authToken, controller.signal)
      .then(data => setCartCount(data?.TongSoLuong || 0))
      .catch(() => {});
    return () => controller.abort();
  }, [authToken]);

  useEffect(() => {
    if (!authToken) {
      setCurrentUser(null);
      setAuthLoading(false);
      return undefined;
    }
    const controller = new AbortController();
    setAuthLoading(true);
    getCurrentUser(authToken, controller.signal)
      .then(result => {
        setCurrentUser(result.data);
        setAuthLoading(false);
      })
      .catch(error => {
        if (error.name === 'AbortError') return;
        if (error.status === 401 || error.status === 403) {
          writeCustomerToken('');
          setAuthToken('');
          setCurrentUser(null);
        }
        setAuthLoading(false);
      });
    return () => controller.abort();
  }, [authToken]);

  function navigatePage(nextPage, params = {}) {
    const target = VALID_PAGES.has(nextPage) ? nextPage : 'home';
    setRoute({ page: target, params });
    if (typeof window !== 'undefined') {
      const hash = hashForRoute(target, params);
      if (window.location.hash !== hash) window.location.hash = hash;
      window.scrollTo?.({ top: 0, behavior: 'instant' });
    }
  }

  function handleAuthSuccess({ token, user }, remember = true) {
    writeCustomerToken(token, remember);
    setAuthToken(token);
    setCurrentUser(user);
    setAuthLoading(false);
    if (page === 'login' || page === 'register') navigatePage('home');
  }

  async function handleLogout() {
    const token = authToken;
    writeCustomerToken('');
    setAuthToken('');
    setCurrentUser(null);
    setAuthLoading(false);
    if (['orders', 'account', 'checkout'].includes(page)) navigatePage('home');
    if (token) {
      try { await logoutAccount(token); } catch { /* stateless token cleared */ }
    }
  }

  const syncCart = data => setCartCount(data?.TongSoLuong || 0);
  const access = canAccessCustomerPage(page, currentUser);

  if (page === 'home') {
    return <HomePage currentUser={currentUser} cartCount={cartCount} onNavigatePage={navigatePage} />;
  }
  if (page === 'shop') {
    return <ShopPage initialQuery={route.params} currentUser={currentUser} cartCount={cartCount} onNavigatePage={navigatePage} />;
  }
  if (page === 'product' && route.params?.productId) {
    return (
      <StoreProductPage
        productId={route.params.productId}
        currentUser={currentUser}
        token={authToken}
        cartCount={cartCount}
        onCartSync={syncCart}
        onNavigatePage={navigatePage}
      />
    );
  }
  if (page === 'cart') {
    return (
      <CartPage
        currentUser={currentUser}
        token={authToken}
        cartCount={cartCount}
        onCartSync={syncCart}
        onNavigatePage={navigatePage}
      />
    );
  }
  if (page === 'login' || page === 'register' || page === 'account') {
    if (authLoading) {
      return (
        <div className="guard-shell">
          <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang kiểm tra tài khoản…</div>
        </div>
      );
    }
    return (
      <AuthPage
        page={page === 'account' && !currentUser ? 'login' : page}
        currentUser={currentUser}
        token={authToken}
        cartCount={cartCount}
        onNavigatePage={navigatePage}
        onAuthSuccess={handleAuthSuccess}
        onUserUpdate={setCurrentUser}
        onLogout={handleLogout}
      />
    );
  }
  if (authLoading) {
    return (
      <div className="guard-shell">
        <div className="loading-state" role="status"><span className="spinner-border spinner-border-sm" />Đang kiểm tra phiên đăng nhập…</div>
      </div>
    );
  }
  if (!access.allowed) {
    return <CustomerAccessGuard access={access} currentUser={currentUser} cartCount={cartCount} onNavigatePage={navigatePage} />;
  }
  if (page === 'checkout') {
    return (
      <CheckoutPage
        currentUser={currentUser}
        token={authToken}
        cartCount={cartCount}
        onCartSync={syncCart}
        onNavigatePage={navigatePage}
      />
    );
  }
  return (
    <OrdersPage
      initialParams={route.params}
      currentUser={currentUser}
      token={authToken}
      cartCount={cartCount}
      onNavigatePage={navigatePage}
    />
  );
}
