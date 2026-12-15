import StoreHeader from '@/components/common/StoreHeader';

export default function StorefrontLayout({ headerProps, children }) {
  return (
    <div className="sf-shell">
      <StoreHeader {...headerProps} />
      {children}
    </div>
  );
}
