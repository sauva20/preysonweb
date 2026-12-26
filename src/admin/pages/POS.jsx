import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import {
  Search, Trash2, Minus, Plus, X, Plane, WifiOff, CloudUpload,
  MoreVertical, LayoutDashboard, ShoppingCart, Box, BarChart2,
  Moon, Sun, Maximize2, Minimize2, LogOut, Smartphone, Store, Wallet, Lock, Tag
} from 'lucide-react';
import { usePromos } from '../../context/PromoContext';
import { confirmLogout, showSuccess } from '../utils/alert';
import { getApiUrl } from '../../utils/apiConfig';
import ShiftModal from '../components/ShiftModal';
import ClosingReceiptModal from '../components/ClosingReceiptModal';
import { useProducts } from '../../context/ProductContext';
import { useOrders } from '../../context/OrderContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useActivity } from '../../context/ActivityContext';
import { useOfflineSync } from '../../context/OfflineSyncContext';
import CashModal from '../components/CashModal';
import QrisModal from '../components/QrisModal';
import InvoiceModal from '../components/InvoiceModal';
import './POS.css';
import './POS-modal.css';

export default function POS() {
  const navigate = useNavigate();
  const { products, categories, fetchProducts, deductStockLocally } = useProducts();
  const { addOrder } = useOrders();
  const { formatPrice, formatEventPrice } = useCurrency();
  const { logActivity } = useActivity();
  const { pendingOrders, addPendingOrder, syncNow, isSyncing } = useOfflineSync();
  const { getDiscountedProduct, vouchers } = usePromos();
  const [cartItems, setCartItems] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [isQrisModalOpen, setIsQrisModalOpen] = useState(false);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [selectedProductForSize, setSelectedProductForSize] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isPosMenuOpen, setIsPosMenuOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => document.body.classList.contains('dark-mode'));
  const [isBrowserFullscreen, setIsBrowserFullscreen] = useState(() => !!document.fullscreenElement);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState(() => (
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true
  ));
  const posMenuRef = useRef(null);

  // Shift Kasir (Open/Close Register) State
  const [activeShift, setActiveShift] = useState(null);
  const [shiftLoading, setShiftLoading] = useState(true);
  const [shiftModalMode, setShiftModalMode] = useState(null); // null | 'open' | 'cashlog' | 'close'
  const [isShiftSubmitting, setIsShiftSubmitting] = useState(false);
  const [closedShiftReceipt, setClosedShiftReceipt] = useState(null);

  const userStr = localStorage.getItem('user');
  const currentUser = userStr ? JSON.parse(userStr) : null;

  const fetchCurrentShift = async ({ autoPrompt = false } = {}) => {
    try {
      const res = await fetch(`${getApiUrl()}/pos/shifts/current`);
      if (!res.ok) throw new Error('Gagal memuat status shift');
      const data = await res.json();
      setActiveShift(data.shift || null);
      if (autoPrompt && !data.shift) {
        setShiftModalMode('open');
      }
      return data.shift || null;
    } catch (err) {
      console.error('Error fetching current shift:', err);
      return null;
    } finally {
      setShiftLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentShift({ autoPrompt: true });
  }, []);

  const ensureShiftOpen = () => {
    if (!activeShift) {
      setShiftModalMode('open');
      return false;
    }
    return true;
  };

  const handleOpenShift = async ({ cashierName, openingCash, openingNote }) => {
    setIsShiftSubmitting(true);
    try {
      const res = await fetch(`${getApiUrl()}/pos/shifts/open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cashierName,
          openingCash,
          openingNote,
          openedBy: currentUser?.email || currentUser?.name || cashierName
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.shift) {
          setActiveShift(data.shift);
          setShiftModalMode(null);
          return;
        }
        throw new Error(data.error || 'Gagal membuka shift kasir.');
      }
      setActiveShift(data.shift);
      setShiftModalMode(null);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Shift dibuka oleh ${data.shift.cashierName}`,
        showConfirmButton: false,
        timer: 2000
      });
      logActivity({
        category: 'POS',
        title: `Buka Shift Kasir (${data.shift.cashierName})`,
        description: `Modal awal laci: ${formatPrice(data.shift.openingCash)}`,
        status: 'success'
      });
    } finally {
      setIsShiftSubmitting(false);
    }
  };

  const handleAddCashLog = async ({ type, amount, note }) => {
    if (!activeShift) return;
    setIsShiftSubmitting(true);
    try {
      const res = await fetch(`${getApiUrl()}/pos/shifts/${activeShift.id}/cash-log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          amount,
          note,
          createdBy: currentUser?.name || activeShift.cashierName
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan catatan kas.');
      }
      setActiveShift(data.shift);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `${type === 'IN' ? 'Kas Masuk' : 'Kas Keluar'} dicatat`,
        showConfirmButton: false,
        timer: 1800
      });
      logActivity({
        category: 'POS',
        title: `${type === 'IN' ? 'Kas Masuk' : 'Kas Keluar'} Shift`,
        description: `${formatPrice(amount)} • ${note}`,
        status: 'info'
      });
    } finally {
      setIsShiftSubmitting(false);
    }
  };

  const handleCloseShift = async ({ closingCash, closingNote }) => {
    if (!activeShift) return;
    setIsShiftSubmitting(true);
    try {
      const res = await fetch(`${getApiUrl()}/pos/shifts/${activeShift.id}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          closingCash,
          closingNote,
          closedBy: currentUser?.name || activeShift.cashierName
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menutup shift.');
      }
      const closed = data.shift;
      setActiveShift(null);
      setShiftModalMode(null);
      setCartItems([]);
      setClosedShiftReceipt(closed);

      const diff = Number(closed.difference) || 0;
      const diffLabel = diff === 0 ? 'Cocok' : diff > 0 ? `Lebih +${formatPrice(diff)}` : `Kurang ${formatPrice(diff)}`;

      logActivity({
        category: 'POS',
        title: `Tutup Shift Kasir (${closed.cashierName})`,
        description: `Expected ${formatPrice(closed.expectedCash)}, Aktual ${formatPrice(closed.closingCash)} (${diffLabel}).`,
        status: diff === 0 ? 'success' : 'warning'
      });
    } finally {
      setIsShiftSubmitting(false);
    }
  };

  const openShiftModalWithRefresh = async (mode) => {
    setIsPosMenuOpen(false);
    if (mode !== 'open') {
      await fetchCurrentShift({ autoPrompt: false });
    }
    setShiftModalMode(mode);
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (posMenuRef.current && !posMenuRef.current.contains(event.target)) {
        setIsPosMenuOpen(false);
      }
    };
    const handleFullscreenChange = () => {
      setIsBrowserFullscreen(!!document.fullscreenElement);
    };
    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
      setIsPwaInstalled(true);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallShortcut = async () => {
    setIsPosMenuOpen(false);

    if (isPwaInstalled) {
      Swal.fire({
        icon: 'info',
        title: 'POS Sudah Terpasang',
        text: 'Aplikasi PreysonPOS sudah aktif dalam mode layar penuh / aplikasi di perangkat ini.',
        confirmButtonColor: 'var(--admin-accent)'
      });
      return;
    }

    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsPwaInstalled(true);
      }
      setDeferredInstallPrompt(null);
      return;
    }

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    Swal.fire({
      icon: 'info',
      title: 'Pintaskan POS ke Layar Depan',
      html: isIOS
        ? '<div style="text-align:left;font-size:14px;line-height:1.6">Untuk iPad / iPhone (Safari):<br/>1. Tekan tombol <b>Share</b> (ikon kotak dengan panah ke atas).<br/>2. Pilih <b>Add to Home Screen</b> / <b>Tambah ke Layar Utama</b>.<br/>3. Tekan <b>Add</b>.</div>'
        : '<div style="text-align:left;font-size:14px;line-height:1.6">Jika dialog otomatis belum muncul di browser ini:<br/>1. Tekan menu <b>⋮</b> di pojok kanan atas browser Chrome/Edge.<br/>2. Pilih <b>Install app</b> atau <b>Add to Home screen</b>.<br/>3. Pastikan halaman dibuka lewat <b>HTTPS</b> (saat sudah online).</div>',
      confirmButtonText: 'Mengerti',
      confirmButtonColor: 'var(--admin-accent)'
    });
  };

  const toggleDarkMode = () => {
    if (document.body.classList.contains('dark-mode')) {
      document.body.classList.remove('dark-mode');
      setIsDarkMode(false);
    } else {
      document.body.classList.add('dark-mode');
      setIsDarkMode(true);
    }
  };

  const toggleBrowserFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.error('Fullscreen toggle failed:', err);
    }
    setIsPosMenuOpen(false);
  };

  const handlePosNavigate = (path) => {
    setIsPosMenuOpen(false);
    if (document.fullscreenElement && path !== '/admin/pos') {
      document.exitFullscreen().catch(() => {});
    }
    navigate(path);
  };

  const handlePosLogout = async () => {
    setIsPosMenuOpen(false);
    if (await confirmLogout()) {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      showSuccess('Anda berhasil keluar dari sistem!');
      navigate('/admin/login?redirect=/admin/pos');
    }
  };
  
  const [isEventMode, setIsEventMode] = useState(() => localStorage.getItem('isEventMode') === 'true');

  // POS Discount States (Auto Product + Voucher + Custom Manual)
  const [applyAutoDiscount, setApplyAutoDiscount] = useState(true);
  const [showDiscountPanel, setShowDiscountPanel] = useState(false);
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState(null); // { code, discountPct }
  const [voucherError, setVoucherError] = useState('');
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);
  const [manualDiscountType, setManualDiscountType] = useState('percent'); // 'percent' | 'fixed'
  const [manualDiscountValue, setManualDiscountValue] = useState('');

  useEffect(() => {
    localStorage.setItem('isEventMode', isEventMode);
  }, [isEventMode]);

  // Barcode Scanner State
  const [scanBuffer, setScanBuffer] = useState('');
  const lastKeyTime = useRef(Date.now());
  const scanTimeout = useRef(null);

  // Global Keydown Listener for Barcode Scanner
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore if user is typing in an actual input field (except maybe the main search bar)
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

      const currentTime = Date.now();

      // Barcode scanners type very fast (usually < 30ms between keystrokes)
      if (currentTime - lastKeyTime.current > 50) {
        setScanBuffer(''); // Reset buffer if it's too slow (likely human typing)
      }

      if (e.key === 'Enter') {
        if (scanBuffer.length > 0) {
          handleScan(scanBuffer);
          setScanBuffer('');
        }
      } else if (e.key.length === 1) { // Only capture single characters
        setScanBuffer(prev => prev + e.key);
      }

      lastKeyTime.current = currentTime;
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [scanBuffer, products, cartItems]);

  const handleScan = (sku) => {
    if (!ensureShiftOpen()) return;
    // 1. Try to find if the scanned SKU matches a specific size SKU
    for (const product of products) {
      let sizesObj = [];
      try {
        sizesObj = typeof product.sizes === 'string' ? JSON.parse(product.sizes) : (product.sizes || []);
      } catch (e) { }

      if (sizesObj && sizesObj.length > 0 && typeof sizesObj[0] === 'object') {
        const matchedSize = sizesObj.find(s => s.sku === sku);
        if (matchedSize) {
          const stockToUse = isEventMode ? product.eventStock : matchedSize.stock;
          const priceToUse = isEventMode ? product.eventPrice : product.price;
          
          addToCart(product, matchedSize.name, stockToUse, priceToUse);
          
          // Optional visual feedback for successful scan
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: `${product.name} (${matchedSize.name}) ditambahkan`,
            showConfirmButton: false,
            timer: 1000
          });
          return;
        }
      }
    }

    // 2. Fallback to base product SKU (for One Size products)
    const product = products.find(p => p.sku === sku);
    if (product) {
      handleProductClick(product);
    } else {
      console.warn('Scanned SKU not found:', sku);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'error',
        title: `SKU ${sku} tidak ditemukan!`,
        showConfirmButton: false,
        timer: 1500
      });
    }
  };

  const handleProductClick = (product) => {
    if (!ensureShiftOpen()) return;
    let sizesObj = [];
    try {
      sizesObj = typeof product.sizes === 'string' ? JSON.parse(product.sizes) : (product.sizes || []);
    } catch (e) { }

    const stockToUse = isEventMode ? product.eventStock : product.stock;
    const priceToUse = isEventMode ? product.eventPrice : product.price;

    if (sizesObj.length > 0 && typeof sizesObj[0] === 'object') {
      setSelectedProductForSize({ product, sizes: sizesObj, priceToUse, stockToUse });
    } else {
      addToCart(product, 'OS', stockToUse, priceToUse);
    }
  };

  const addToCart = (product, sizeName, maxStock, priceOverride) => {
    if (maxStock <= 0) {
      Swal.fire({ icon: 'error', text: 'Out of stock!', confirmButtonColor: 'var(--admin-accent)' });
      return;
    }
    const price = priceOverride !== undefined ? priceOverride : (isEventMode ? product.eventPrice : product.price);
    
    const existing = cartItems.find(item => item.id === product.id && item.size === sizeName);
    if (existing) {
      if (existing.quantity >= maxStock) {
        Swal.fire({ icon: 'warning', text: `Cannot add more. Only ${maxStock} in stock.`, confirmButtonColor: 'var(--admin-accent)' });
        return;
      }
      setCartItems(cartItems.map(item =>
        (item.id === product.id && item.size === sizeName) ? { ...item, quantity: item.quantity + 1 } : item
      ));
    } else {
      // Need a unique key for cart items if same product different sizes
      setCartItems([...cartItems, { ...product, cartItemId: Date.now() + Math.random(), quantity: 1, size: sizeName, maxStock, price }]);
    }
  };

  const getItemUnitDiscount = (item) => {
    if (!applyAutoDiscount) return 0;
    const basePrice = Number(item.price) || 0;
    const discountedInfo = getDiscountedProduct({ ...item, price: basePrice });
    if (discountedInfo?.discountData && discountedInfo.discountPrice !== undefined) {
      return Math.max(0, Math.round(basePrice - discountedInfo.discountPrice));
    }
    return 0;
  };

  const subtotal = cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const autoProductDiscount = applyAutoDiscount
    ? cartItems.reduce((sum, item) => sum + (getItemUnitDiscount(item) * item.quantity), 0)
    : 0;
  const afterAutoSubtotal = Math.max(0, subtotal - autoProductDiscount);

  const voucherDiscount = appliedVoucher
    ? Math.round(afterAutoSubtotal * (Number(appliedVoucher.discountPct) / 100))
    : 0;
  const afterVoucherSubtotal = Math.max(0, afterAutoSubtotal - voucherDiscount);

  const numericManualDiscount = Math.max(0, Number(manualDiscountValue) || 0);
  const manualDiscount = numericManualDiscount > 0
    ? (manualDiscountType === 'percent'
        ? Math.round(afterVoucherSubtotal * (Math.min(100, numericManualDiscount) / 100))
        : Math.min(afterVoucherSubtotal, Math.round(numericManualDiscount)))
    : 0;

  const totalDiscount = Math.min(subtotal, autoProductDiscount + voucherDiscount + manualDiscount);
  const tax = 0;
  const total = Math.max(0, subtotal - totalDiscount);

  const handleApplyVoucher = async () => {
    const code = voucherInput.trim().toUpperCase();
    if (!code) return;
    setVoucherError('');
    setIsValidatingVoucher(true);
    try {
      const res = await fetch(`${getApiUrl()}/checkout/validate-voucher`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      if (res.ok) {
        const data = await res.json();
        setAppliedVoucher({ code, discountPct: Number(data.discountPct) || 0 });
        setVoucherInput('');
      } else {
        const data = await res.json().catch(() => ({}));
        setVoucherError(data.error || 'Kode voucher tidak valid / kadaluarsa.');
      }
    } catch (err) {
      // Offline fallback to cached PromoContext vouchers
      const found = vouchers.find(v => String(v.code).toUpperCase() === code && v.isActive && !v.isExpired);
      if (found) {
        setAppliedVoucher({ code: found.code, discountPct: Number(found.value) || 0 });
        setVoucherInput('');
      } else {
        setVoucherError('Gagal validasi voucher.');
      }
    } finally {
      setIsValidatingVoucher(false);
    }
  };

  const displayPrice = (amount) => {
    return isEventMode ? formatEventPrice(amount) : formatPrice(amount);
  };

  const handleQuantity = (cartItemId, delta) => {
    setCartItems(cartItems.map(item => {
      if (item.cartItemId === cartItemId) {
        const newQ = item.quantity + delta;
        const stockLimit = item.maxStock || item.stock;
        if (newQ > stockLimit) {
          Swal.fire({ icon: 'warning', text: `Cannot add more. Only ${stockLimit} in stock.`, confirmButtonColor: 'var(--admin-accent)' });
          return item;
        }
        return { ...item, quantity: Math.max(1, newQ) };
      }
      return item;
    }));
  };

  const handleRemove = (cartItemId) => {
    Swal.fire({
      title: 'Hapus Item?',
      text: "Yakin ingin menghapus item ini dari keranjang?",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: 'var(--admin-border-dark)',
      confirmButtonText: 'Ya, hapus!'
    }).then((result) => {
      if (result.isConfirmed) {
        setCartItems(cartItems.filter(item => item.cartItemId !== cartItemId));
      }
    });
  };

  const handleClearCart = () => {
    Swal.fire({
      title: 'Kosongkan Keranjang?',
      text: "Yakin ingin menghapus semua item dari pesanan ini?",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: 'var(--admin-border-dark)',
      confirmButtonText: 'Ya, kosongkan!'
    }).then((result) => {
      if (result.isConfirmed) {
        setCartItems([]);
        setAppliedVoucher(null);
        setVoucherInput('');
        setVoucherError('');
        setManualDiscountValue('');
      }
    });
  };

  const handleCharge = () => {
    if (!ensureShiftOpen()) return;
    if (cartItems.length === 0) return;

    if (paymentMethod === 'CASH') {
      setIsCashModalOpen(true);
    } else if (paymentMethod === 'QRIS') {
      setIsQrisModalOpen(true);
    } else {
      processOrder({}); // Process without customer details for other methods
    }
  };

  const processOrder = async (details = {}) => {
    try {
      const orderPayload = {
        items: cartItems.map(item => {
          const unitDiscount = getItemUnitDiscount(item);
          return {
            productId: item.id,
            name: item.name,
            size: item.size,
            quantity: item.quantity,
            price: Math.max(0, item.price - unitDiscount),
            originalPrice: item.price
          };
        }),
        subtotal,
        discount: totalDiscount,
        voucherCode: appliedVoucher?.code || null,
        tax,
        total,
        source: 'POS',
        paymentMethod,
        status: 'Completed',
        customerName: details.customerName || '',
        customerEmail: details.customerEmail || '',
        received: details.received || 0,
        change: details.change || 0,
        date: new Date().toISOString(),
        isEvent: isEventMode
      };

      if (isEventMode || !navigator.onLine) {
        // Save to offline queue and instantly deduct stock locally
        addPendingOrder(orderPayload);
        if (deductStockLocally) {
          deductStockLocally(orderPayload.items, isEventMode);
        }
        // Instead of Swal, we show Invoice
      } else {
        // Send directly to API
        await addOrder(orderPayload);
      }

      if (fetchProducts && !isEventMode && navigator.onLine) {
        await fetchProducts();
      }

      setCartItems([]);
      setAppliedVoucher(null);
      setVoucherInput('');
      setVoucherError('');
      setManualDiscountValue('');
      setIsCashModalOpen(false);
      setIsQrisModalOpen(false);
      setCompletedOrder(orderPayload); // Open the invoice modal
      
      logActivity({
        category: 'POS',
        title: `Transaksi POS Berhasil (${paymentMethod})`,
        description: `Pembayaran ${paymentMethod} atas ${cartItems.length} jenis item senilai ${formatPrice(total)} diproses.`,
        status: 'success'
      });
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: 'Failed to process transaction.', confirmButtonColor: 'var(--admin-accent)' });
    }
  };

  return (
    <div className="pos-page">
      {/* Main Catalog Area */}
      <div className="pos-main">
        {/* Fullscreen POS Top Row: 3-Dot Navigation Menu + Search Bar */}
        <div className="pos-topbar">
          <div className="pos-menu-wrapper" ref={posMenuRef}>
            <button
              type="button"
              className={`pos-menu-btn ${isPosMenuOpen ? 'active' : ''}`}
              onClick={() => setIsPosMenuOpen(prev => !prev)}
              title="Menu POS"
              aria-label="Menu POS"
              aria-expanded={isPosMenuOpen}
            >
              <MoreVertical size={20} />
            </button>

            {isPosMenuOpen && (
              <div className="pos-menu-dropdown">
                <div className="pos-menu-header">
                  <div className="pos-menu-brand">PREYSON POS</div>
                  <div className="pos-menu-user">
                    {currentUser?.name || 'Admin Preyson'} &bull; {(currentUser?.role || 'OWNER').toUpperCase()}
                  </div>
                </div>

                <div className="pos-menu-section">
                  {activeShift ? (
                    <>
                      <button type="button" className="pos-menu-item" onClick={() => openShiftModalWithRefresh('cashlog')}>
                        <Wallet size={17} />
                        <span>Kas Masuk / Keluar</span>
                        <span className="pos-menu-badge on">OPEN</span>
                      </button>
                      <button type="button" className="pos-menu-item danger" onClick={() => openShiftModalWithRefresh('close')}>
                        <Lock size={17} />
                        <span>Tutup Shift ({activeShift.cashierName})</span>
                      </button>
                    </>
                  ) : (
                    <button type="button" className="pos-menu-item primary" onClick={() => openShiftModalWithRefresh('open')}>
                      <Store size={17} />
                      <span>Buka Shift Kasir</span>
                      <span className="pos-menu-badge alert">OFF</span>
                    </button>
                  )}
                </div>

                <div className="pos-menu-divider" />

                <div className="pos-menu-section">
                  <button type="button" className="pos-menu-item primary" onClick={() => handlePosNavigate('/admin/pos/dashboard')}>
                    <LayoutDashboard size={17} />
                    <span>Dashboard POS</span>
                  </button>
                  {currentUser?.role !== 'cashier' && (
                    <button type="button" className="pos-menu-item" onClick={() => handlePosNavigate('/admin/dashboard')}>
                      <Store size={17} />
                      <span>Dashboard Admin (Global)</span>
                    </button>
                  )}
                  <button type="button" className="pos-menu-item" onClick={() => handlePosNavigate('/admin/orders')}>
                    <ShoppingCart size={17} />
                    <span>Transaksi</span>
                  </button>
                  <button type="button" className="pos-menu-item" onClick={() => handlePosNavigate('/admin/products')}>
                    <Box size={17} />
                    <span>Produk &amp; Stok</span>
                  </button>
                  <button type="button" className="pos-menu-item" onClick={() => handlePosNavigate('/admin/reports')}>
                    <BarChart2 size={17} />
                    <span>Laporan</span>
                  </button>
                </div>

                <div className="pos-menu-divider" />

                <div className="pos-menu-section">
                  <button
                    type="button"
                    className="pos-menu-item"
                    onClick={() => {
                      setIsEventMode(!isEventMode);
                      setIsPosMenuOpen(false);
                    }}
                  >
                    <Plane size={17} />
                    <span>Mode Luar Negeri</span>
                    <span className={`pos-menu-badge ${isEventMode ? 'on' : ''}`}>
                      {isEventMode ? 'ON' : 'OFF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="pos-menu-item"
                    onClick={() => {
                      if (pendingOrders.length > 0 && !isSyncing) {
                        syncNow();
                      }
                      setIsPosMenuOpen(false);
                    }}
                    disabled={pendingOrders.length === 0 || isSyncing}
                  >
                    <CloudUpload size={17} />
                    <span>{isSyncing ? 'Menyinkronkan...' : 'Sync Offline'}</span>
                    {pendingOrders.length > 0 && (
                      <span className="pos-menu-badge alert">{pendingOrders.length}</span>
                    )}
                  </button>
                  <button type="button" className="pos-menu-item" onClick={toggleDarkMode}>
                    {isDarkMode ? <Sun size={17} /> : <Moon size={17} />}
                    <span>{isDarkMode ? 'Mode Terang' : 'Mode Gelap'}</span>
                  </button>
                  <button type="button" className="pos-menu-item" onClick={toggleBrowserFullscreen}>
                    {isBrowserFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                    <span>{isBrowserFullscreen ? 'Keluar Fullscreen' : 'Fullscreen Browser'}</span>
                  </button>
                  <button type="button" className="pos-menu-item" onClick={handleInstallShortcut}>
                    <Smartphone size={17} />
                    <span>{isPwaInstalled ? 'POS Terpasang' : 'Pintaskan POS'}</span>
                    {isPwaInstalled && <span className="pos-menu-badge on">AKTIF</span>}
                  </button>
                </div>

                <div className="pos-menu-divider" />

                <div className="pos-menu-section">
                  <button type="button" className="pos-menu-item danger" onClick={handlePosLogout}>
                    <LogOut size={17} />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="pos-search-bar" style={{ flex: 1 }}>
            <div className="search-wrapper" style={{ display: 'flex', alignItems: 'center', backgroundColor: 'var(--admin-surface)', border: '1px solid var(--admin-border)', borderRadius: '6px', padding: '10px 16px' }}>
              <Search size={18} color="var(--admin-text-muted)" style={{ marginRight: '8px' }} />
              <input
                type="text"
                placeholder="SEARCH SKU, NAME, OR SCAN BARCODE..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ flex: 1, background: 'none', border: 'none', color: 'var(--admin-text)', outline: 'none', fontSize: '13px', fontWeight: '600', letterSpacing: '0.5px' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.target.value) {
                    handleScan(e.target.value);
                    setSearchQuery(''); // Clear after scan
                  }
                }}
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} style={{ background: 'none', border: 'none', color: 'var(--admin-text-muted)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
                  <X size={16} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Offline Sync, Shift Status & Event Mode Banner */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', backgroundColor: isEventMode ? '#fff3cd' : 'var(--admin-surface)', border: isEventMode ? '1px solid #ffe69c' : '1px solid var(--admin-border)', borderRadius: '6px', padding: '10px 16px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => openShiftModalWithRefresh(activeShift ? 'close' : 'open')}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px',
                backgroundColor: activeShift ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)',
                color: activeShift ? '#059669' : '#dc2626',
                border: activeShift ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(239, 68, 68, 0.35)',
                padding: '7px 14px', borderRadius: '6px', cursor: 'pointer', fontWeight: '700', fontSize: '12px'
              }}
            >
              {activeShift ? <Store size={15} /> : <Lock size={15} />}
              {shiftLoading
                ? 'Memuat Shift...'
                : activeShift
                ? `SHIFT AKTIF: ${activeShift.cashierName}`
                : 'SHIFT BELUM DIBUKA'}
            </button>

            <button 
              onClick={() => setIsEventMode(!isEventMode)}
              style={{
                display: 'flex', alignItems: 'center', gap: '8px', 
                backgroundColor: isEventMode ? '#f59e0b' : 'var(--admin-bg)', 
                color: isEventMode ? '#fff' : 'var(--admin-text)', 
                border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold'
              }}
            >
              <Plane size={16} /> 
              {isEventMode ? 'MODE LUAR NEGERI (AKTIF)' : 'MODE LUAR NEGERI'}
            </button>
            {pendingOrders.length > 0 && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#ef4444', fontWeight: 'bold', fontSize: '13px' }}>
                <WifiOff size={16} /> {pendingOrders.length} Transaksi Tertunda!
              </span>
            )}
          </div>

          {pendingOrders.length > 0 && (
            <button 
              onClick={syncNow}
              disabled={isSyncing}
              style={{
                display: 'flex', alignItems: 'center', gap: '6px', 
                backgroundColor: '#3b82f6', color: '#fff', border: 'none', 
                padding: '8px 16px', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold'
              }}
            >
              <CloudUpload size={16} /> {isSyncing ? 'Menyinkronkan...' : 'SYNC SEKARANG'}
            </button>
          )}
        </div>

        <div className="pos-filters">
          <button
            className={`pos-filter-btn ${activeCategory === 'ALL' ? 'active' : ''}`}
            onClick={() => setActiveCategory('ALL')}
          >
            ALL ITEMS
          </button>
          <button
            className={`pos-filter-btn ${activeCategory === 'TOP_WK' ? 'active' : ''}`}
            onClick={() => setActiveCategory('TOP_WK')}
          >
            TOP SALE WK
          </button>
          <button
            className={`pos-filter-btn ${activeCategory === 'TOP_MO' ? 'active' : ''}`}
            onClick={() => setActiveCategory('TOP_MO')}
          >
            TOP SALE MO
          </button>
          {categories.map(c => (
            <button
              key={c.id}
              className={`pos-filter-btn ${activeCategory === c.id ? 'active' : ''}`}
              onClick={() => setActiveCategory(c.id)}
            >
              {c.name.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="pos-product-grid">
          {products
            .filter(p => {
              const q = searchQuery.toLowerCase().trim();
              const matchesSearch = !q || 
                String(p.name || '').toLowerCase().includes(q) || 
                String(p.sku || '').toLowerCase().includes(q) ||
                String(p.category?.name || p.categoryId || '').toLowerCase().includes(q);
              
              if (!matchesSearch) return false;
              if (activeCategory === 'ALL' || activeCategory === 'TOP_WK' || activeCategory === 'TOP_MO') return true;
              return p.categoryId === activeCategory;
            })
            .sort((a, b) => {
              if (activeCategory === 'TOP_WK' || activeCategory === 'TOP_MO') {
                return b.sold - a.sold;
              }
              return 0;
            })
            .map(product => {
              const basePrice = isEventMode ? product.eventPrice : product.price;
              const discInfo = applyAutoDiscount ? getDiscountedProduct({ ...product, price: basePrice }) : null;
              const hasDiscount = !!(discInfo?.discountData && discInfo.discountPrice < basePrice);
              const badgeText = hasDiscount
                ? (discInfo.discountData.type === 'percentage'
                    ? `-${discInfo.discountData.value}%`
                    : `-${displayPrice(discInfo.discountData.value)}`)
                : null;
              return (
                <div className="pos-product-card" key={product.id} onClick={() => handleProductClick(product)}>
                  <div
                    className={`pos-card-image ${!product.image ? 'bg-gray' : ''}`}
                    style={product.image ? { backgroundImage: `url('${product.image}')` } : {}}
                  >
                    <div className="pos-badges">
                      <span className={`pos-stock-badge ${(isEventMode ? product.eventStock : product.stock) < 5 ? 'low-stock' : ''}`}>{isEventMode ? product.eventStock : product.stock} IN STOCK</span>
                      {hasDiscount && <span className="pos-discount-badge">{badgeText}</span>}
                      {product.sold > 0 && <span className="pos-sold-badge">{product.sold} SOLD</span>}
                    </div>
                  </div>
                  <div className="pos-card-info">
                    <h4>{product.name}</h4>
                    <div className="pos-card-footer">
                      <span className="sku">{product.sku}</span>
                      <span className="price" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.1 }}>
                        {hasDiscount && (
                          <span style={{ fontSize: '11px', color: 'var(--admin-text-muted)', textDecoration: 'line-through', fontWeight: 600 }}>
                            {displayPrice(basePrice)}
                          </span>
                        )}
                        <span>{displayPrice(hasDiscount ? discInfo.discountPrice : basePrice)}</span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Cart Sidebar */}
      <div className="pos-cart-sidebar">
        <div className="cart-header">
          <h2>CURRENT ORDER</h2>
          <button className="clear-btn" onClick={handleClearCart}>
            <Trash2 size={14} /> CLEAR
          </button>
        </div>

        <div className="pos-cart-items">
          {cartItems.map(item => {
            const unitDiscount = getItemUnitDiscount(item);
            const itemTotalNormal = item.price * item.quantity;
            const itemTotalAfterDisc = Math.max(0, (item.price - unitDiscount) * item.quantity);
            return (
            <div className="pos-cart-item" key={item.cartItemId}>
              <div className="pos-cart-item-row">
                <h4>{item.name}</h4>
                <span className="pos-item-price" style={{ textAlign: 'right' }}>
                  {unitDiscount > 0 && (
                    <div style={{ fontSize: '11px', color: 'var(--admin-text-muted)', textDecoration: 'line-through', fontWeight: 500 }}>
                      {displayPrice(itemTotalNormal)}
                    </div>
                  )}
                  <div>{displayPrice(itemTotalAfterDisc)}</div>
                </span>
              </div>
              <div className="pos-cart-item-meta">
                SIZE: {item.size} | {item.sku}
                {unitDiscount > 0 && (
                  <span className="pos-cart-disc-tag">DISKON -{displayPrice(unitDiscount * item.quantity)}</span>
                )}
              </div>
              <div className="pos-cart-item-controls">
                <div className="qty-control">
                  <button 
                    onClick={() => handleQuantity(item.cartItemId, -1)}
                    disabled={item.quantity <= 1}
                    style={{ opacity: item.quantity <= 1 ? 0.4 : 1, cursor: item.quantity <= 1 ? 'not-allowed' : 'pointer' }}
                  >
                    <Minus size={14} />
                  </button>
                  <span>{item.quantity}</span>
                  <button 
                    onClick={() => handleQuantity(item.cartItemId, 1)}
                    disabled={item.quantity >= (item.maxStock || item.stock)}
                    style={{ opacity: item.quantity >= (item.maxStock || item.stock) ? 0.4 : 1, cursor: item.quantity >= (item.maxStock || item.stock) ? 'not-allowed' : 'pointer' }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
                <button className="remove-btn" onClick={() => handleRemove(item.cartItemId)}>
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            );
          })}
        </div>

        <div className="cart-footer">
          <div className="payment-method-section">
            <span className="section-label">PAYMENT METHOD</span>
            <div className="payment-buttons" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
              <button
                className={`pay-btn ${paymentMethod === 'CASH' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('CASH')}
              >
                CASH
              </button>
              <button
                className={`pay-btn ${paymentMethod === 'QRIS' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('QRIS')}
              >
                QRIS
              </button>
              <button
                className={`pay-btn ${paymentMethod === 'ECOMMERCE' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('ECOMMERCE')}
              >
                ECOMMERCE
              </button>
            </div>
          </div>

          {/* POS Discount Controls */}
          <div className="pos-discount-controls">
            <div className="pos-discount-header-row">
              <label className="pos-auto-disc-toggle">
                <input
                  type="checkbox"
                  checked={applyAutoDiscount}
                  onChange={(e) => setApplyAutoDiscount(e.target.checked)}
                />
                <span>Diskon Produk Otomatis</span>
              </label>
              <button
                type="button"
                className={`pos-disc-panel-btn ${showDiscountPanel || appliedVoucher || manualDiscount > 0 ? 'active' : ''}`}
                onClick={() => setShowDiscountPanel(prev => !prev)}
              >
                <Tag size={12} /> {showDiscountPanel ? 'Tutup' : 'Voucher / Manual'}
              </button>
            </div>

            {showDiscountPanel && (
              <div className="pos-discount-panel">
                {/* Voucher Code */}
                <div className="pos-disc-block">
                  <span className="pos-disc-mini-label">KODE VOUCHER</span>
                  {appliedVoucher ? (
                    <div className="pos-voucher-chip">
                      <span>{appliedVoucher.code} (-{appliedVoucher.discountPct}%)</span>
                      <button type="button" onClick={() => setAppliedVoucher(null)} aria-label="Hapus voucher">
                        <X size={13} />
                      </button>
                    </div>
                  ) : (
                    <div className="pos-voucher-row">
                      <input
                        type="text"
                        placeholder="Masukkan kode..."
                        value={voucherInput}
                        onChange={(e) => {
                          setVoucherInput(e.target.value.toUpperCase());
                          if (voucherError) setVoucherError('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyVoucher();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleApplyVoucher}
                        disabled={isValidatingVoucher || !voucherInput.trim()}
                      >
                        {isValidatingVoucher ? '...' : 'PAKAI'}
                      </button>
                    </div>
                  )}
                  {voucherError && <div className="pos-disc-error">{voucherError}</div>}
                </div>

                {/* Manual Cashier Discount */}
                <div className="pos-disc-block">
                  <span className="pos-disc-mini-label">DISKON MANUAL KASIR</span>
                  <div className="pos-manual-disc-row">
                    <div className="pos-manual-type-toggle">
                      <button
                        type="button"
                        className={manualDiscountType === 'percent' ? 'active' : ''}
                        onClick={() => setManualDiscountType('percent')}
                      >
                        %
                      </button>
                      <button
                        type="button"
                        className={manualDiscountType === 'fixed' ? 'active' : ''}
                        onClick={() => setManualDiscountType('fixed')}
                      >
                        Rp
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder={manualDiscountType === 'percent' ? '0 - 100' : 'Nominal Rp'}
                      value={manualDiscountValue}
                      onChange={(e) => setManualDiscountValue(e.target.value.replace(/[^\d]/g, ''))}
                    />
                    {manualDiscountValue && (
                      <button
                        type="button"
                        className="pos-manual-clear"
                        onClick={() => setManualDiscountValue('')}
                        aria-label="Hapus diskon manual"
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="cart-summary">
            <div className="summary-row">
              <span>SUBTOTAL</span>
              <span>{displayPrice(subtotal)}</span>
            </div>
            <div className="summary-row">
              <span>DISCOUNT</span>
              <span style={{ color: totalDiscount > 0 ? '#10b981' : undefined }}>
                {totalDiscount > 0 ? `-${displayPrice(totalDiscount)}` : displayPrice(0)}
              </span>
            </div>
            {autoProductDiscount > 0 && (
              <div className="summary-row pos-disc-subrow">
                <span>• Diskon Produk</span>
                <span>-{displayPrice(autoProductDiscount)}</span>
              </div>
            )}
            {voucherDiscount > 0 && appliedVoucher && (
              <div className="summary-row pos-disc-subrow">
                <span>• Voucher ({appliedVoucher.code})</span>
                <span>-{displayPrice(voucherDiscount)}</span>
              </div>
            )}
            {manualDiscount > 0 && (
              <div className="summary-row pos-disc-subrow">
                <span>• Manual ({manualDiscountType === 'percent' ? `${Math.min(100, numericManualDiscount)}%` : 'Rp'})</span>
                <span>-{displayPrice(manualDiscount)}</span>
              </div>
            )}
            <div className="summary-divider"></div>
            <div className="summary-row total-row">
              <span>TOTAL</span>
              <span className="total-amount">{displayPrice(total)}</span>
            </div>
          </div>

          <button className="charge-btn" onClick={handleCharge} disabled={cartItems.length === 0}>
            CHARGE &rarr;
          </button>
        </div>
      </div>

      {isCashModalOpen && (
        <CashModal
          isOpen={true}
          total={total}
          cartItems={cartItems}
          subtotal={subtotal}
          tax={tax}
          onClose={() => setIsCashModalOpen(false)}
          onConfirm={(details) => processOrder(details)}
          isEventMode={isEventMode}
        />
      )}

      {isQrisModalOpen && (
        <QrisModal
          isOpen={true}
          total={total}
          cartItems={cartItems}
          subtotal={subtotal}
          tax={tax}
          onClose={() => setIsQrisModalOpen(false)}
          onConfirm={(details) => processOrder(details)}
          isEventMode={isEventMode}
        />
      )}

      {completedOrder && (
        <InvoiceModal
          isOpen={true}
          onClose={() => setCompletedOrder(null)}
          order={completedOrder}
          isEventMode={isEventMode}
        />
      )}

      {selectedProductForSize && (
        <div className="pos-modal-overlay">
          <div className="pos-modal-content" style={{ position: 'relative' }}>
            <button 
              onClick={() => setSelectedProductForSize(null)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--admin-text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <X size={20} />
            </button>
            <h2>Select Size for {selectedProductForSize.product.name}</h2>
            <div className="size-grid">
              {selectedProductForSize.sizes.map((s, idx) => {
                const sObj = typeof s === 'string' ? { name: s, stock: selectedProductForSize.product.stock } : s;
                const actualStock = isEventMode ? selectedProductForSize.stockToUse : sObj.stock;
                return (
                  <button
                    key={idx}
                    className={`size-btn ${actualStock <= 0 ? 'disabled' : ''}`}
                    onClick={() => {
                      if (actualStock > 0) {
                        addToCart(selectedProductForSize.product, sObj.name, actualStock, selectedProductForSize.priceToUse);
                        setSelectedProductForSize(null);
                      }
                    }}
                    disabled={actualStock <= 0}
                  >
                    <span className="size-name">{sObj.name}</span>
                    <span className="size-stock">{actualStock > 0 ? `${actualStock} in stock` : 'Out of stock'}</span>
                  </button>
                );
              })}
            </div>
            <div className="current-cart-info" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '20px', fontSize: '14px', color: 'var(--admin-accent)', fontWeight: '600' }}>
              {selectedProductForSize.sizes.map(s => {
                const inCart = cartItems.find(item => item.id === selectedProductForSize.product.id && item.size === s.name);
                if (inCart) {
                  return (
                    <div key={s.name} style={{ display: 'flex', alignItems: 'center', margin: '4px 0', gap: '12px' }}>
                      <span style={{ width: '40px', textAlign: 'right', fontWeight: '700' }}>{s.name}</span>
                      <span style={{ color: 'var(--admin-border-dark)', fontSize: '12px' }}>|</span>
                      <span style={{ width: '60px', textAlign: 'left' }}>{inCart.quantity} item</span>
                    </div>
                  );
                }
                return null;
              })}
            </div>
            <div className="modal-actions">
              <button className="btn-save" onClick={() => setSelectedProductForSize(null)}>Simpan</button>
            </div>
          </div>
        </div>
      )}
      {shiftModalMode && (
        <ShiftModal
          isOpen={true}
          mode={shiftModalMode}
          shift={activeShift}
          defaultCashierName={currentUser?.name || ''}
          isSubmitting={isShiftSubmitting}
          onClose={() => setShiftModalMode(null)}
          onOpenShift={handleOpenShift}
          onAddCashLog={handleAddCashLog}
          onCloseShift={handleCloseShift}
        />
      )}

      {closedShiftReceipt && (
        <ClosingReceiptModal
          isOpen={true}
          shift={closedShiftReceipt}
          onClose={() => setClosedShiftReceipt(null)}
        />
      )}
    </div>
  );
}
