import React, { useState, useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import './AdminLayout.css';
import './pages/Dashboard.css';
import './pages/POS.css';
import './pages/Products.css';
import './pages/Orders.css';
import './pages/Discount.css';
import './pages/Campaign.css';
import './pages/Customers.css';
import './pages/Reports.css';
import './pages/ActivityLog.css';
import './pages/Settings.css';

export default function AdminLayout() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const userStr = localStorage.getItem('user');
    const user = userStr ? JSON.parse(userStr) : null;
    if (!user || user.role === 'customer') {
      const targetPath = location.pathname + location.search;
      const redirectParam = targetPath && targetPath !== '/admin' && targetPath !== '/admin/dashboard'
        ? `?redirect=${encodeURIComponent(targetPath)}`
        : '';
      navigate(`/admin/login${redirectParam}`, { replace: true });
      return;
    }

    if (user.role === 'cashier') {
      const restrictedPaths = ['/admin/discount', '/admin/customers', '/admin/campaign', '/admin/settings'];
      if (restrictedPaths.some(p => location.pathname.startsWith(p))) {
        navigate('/admin/dashboard');
      }
    }
  }, [location.pathname, navigate]);
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 992) {
        setIsSidebarCollapsed(true);
      } else {
        setIsSidebarCollapsed(false);
      }
    };
    
    // Initial check
    handleResize();

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleSidebarLinkClick = () => {
    if (window.innerWidth <= 992) {
      setIsSidebarCollapsed(true);
    }
  };

  const isPosFullscreen = location.pathname.startsWith('/admin/pos');

  return (
    <div className={`admin-layout ${isSidebarCollapsed ? 'collapsed' : ''} ${isPosFullscreen ? 'pos-fullscreen' : ''}`}>
      {/* Mobile overlay backdrop */}
      {!isPosFullscreen && !isSidebarCollapsed && (
        <div className="sidebar-mobile-backdrop" onClick={() => setIsSidebarCollapsed(true)}></div>
      )}
      
      {!isPosFullscreen && (
        <Sidebar isCollapsed={isSidebarCollapsed} onLinkClick={handleSidebarLinkClick} />
      )}
      <div className="admin-main">
        {!isPosFullscreen && (
          <Topbar 
            isSidebarCollapsed={isSidebarCollapsed} 
            onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)} 
          />
        )}
        <div className="admin-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
