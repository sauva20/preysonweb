import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, RefreshCw, LayoutDashboard, Store, Lock,
  Wallet, ShoppingBag, Package, Clock, Printer, CreditCard
} from 'lucide-react';
import { useOrders } from '../../context/OrderContext';
import { useProducts } from '../../context/ProductContext';
import { getApiUrl } from '../../utils/apiConfig';
import ClosingReceiptModal from '../components/ClosingReceiptModal';
import './POSDashboard.css';

const formatRupiah = (num) => `Rp ${Math.round(Number(num) || 0).toLocaleString('id-ID')}`;

const formatDateTime = (value) => {
  if (!value) return '-';
  return new Date(value).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function POSDashboard() {
  const navigate = useNavigate();
  const { orders, fetchOrders } = useOrders();
  const { products } = useProducts();

  const [range, setRange] = useState('today'); // 'today' | '7d' | '30d' | 'all'
  const [activeShift, setActiveShift] = useState(null);
  const [recentShifts, setRecentShifts] = useState([]);
  const [loadingShifts, setLoadingShifts] = useState(true);
  const [receiptShift, setReceiptShift] = useState(null);

  const userStr = localStorage.getItem('user');
  const currentUser = userStr ? JSON.parse(userStr) : null;
  const isCashier = currentUser?.role === 'cashier';

  const loadShiftData = useCallback(async () => {
    setLoadingShifts(true);
    try {
      const [currRes, listRes] = await Promise.all([
        fetch(`${getApiUrl()}/pos/shifts/current`),
        fetch(`${getApiUrl()}/pos/shifts`)
      ]);
      if (currRes.ok) {
        const currData = await currRes.json();
        setActiveShift(currData.shift || null);
      }
      if (listRes.ok) {
        const listData = await listRes.json();
        setRecentShifts(Array.isArray(listData) ? listData : []);
      }
    } catch (err) {
      console.error('Failed loading POS shift dashboard data:', err);
    } finally {
      setLoadingShifts(false);
    }
  }, []);

  useEffect(() => {
    loadShiftData();
  }, [loadShiftData]);

  const handleRefresh = async () => {
    await Promise.all([
      fetchOrders ? fetchOrders() : Promise.resolve(),
      loadShiftData()
    ]);
  };

  // Strictly POS orders only (separate from global Admin Dashboard)
  const posOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    return (orders || []).filter((o) => {
      const src = String(o.source || '').toUpperCase();
      if (!src.includes('POS')) return false;
      if (String(o.status || '') === 'Cancelled') return false;

      if (range === 'all') return true;
      const d = new Date(o.date);
      if (range === 'today') return d >= startOfToday;
      if (range === '7d') return d >= new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      if (range === '30d') return d >= new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      return true;
    });
  }, [orders, range]);

  const metrics = useMemo(() => {
    let totalRevenue = 0;
    let cashTotal = 0;
    let qrisTotal = 0;
    let ecomTotal = 0;
    let totalItemsSold = 0;
    const productMap = new Map();

    const productLookup = new Map((products || []).map((p) => [p.id, p]));

    for (const ord of posOrders) {
      const amt = Number(ord.total) || 0;
      totalRevenue += amt;
      const method = String(ord.paymentMethod || '').toUpperCase();
      if (method === 'CASH') cashTotal += amt;
      else if (method === 'QRIS') qrisTotal += amt;
      else if (method === 'ECOMMERCE') ecomTotal += amt;

      for (const item of ord.items || []) {
        const qty = Number(item.quantity) || 0;
        const price = Number(item.price) || 0;
        totalItemsSold += qty;

        const pid = item.productId;
        const prod = productLookup.get(pid);
        const name = item.name || prod?.name || `Product #${pid}`;
        const sku = prod?.sku || '';
        const key = `${pid}`;

        if (productMap.has(key)) {
          const prev = productMap.get(key);
          prev.qty += qty;
          prev.revenue += qty * price;
        } else {
          productMap.set(key, { productId: pid, name, sku, qty, revenue: qty * price });
        }
      }
    }

    const txCount = posOrders.length;
    const aov = txCount > 0 ? totalRevenue / txCount : 0;
    const topProducts = Array.from(productMap.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5);

    return {
      totalRevenue,
      cashTotal,
      qrisTotal,
      ecomTotal,
      totalItemsSold,
      txCount,
      aov,
      topProducts
    };
  }, [posOrders, products]);

  const pct = (part) => (metrics.totalRevenue > 0 ? Math.round((part / metrics.totalRevenue) * 100) : 0);

  const rangeLabel = {
    today: 'Hari Ini',
    '7d': '7 Hari',
    '30d': '30 Hari',
    all: 'Semua'
  }[range];

  return (
    <div className="pos-dash-page">
      <div className="pos-dash-header">
        <div className="pos-dash-header-left">
          <button
            type="button"
            className="pos-dash-back-btn"
            onClick={() => navigate('/admin/pos')}
          >
            <ArrowLeft size={16} />
            Kembali ke POS
          </button>

          <div className="pos-dash-titles">
            <h1>DASHBOARD POS</h1>
            <p>Ringkasan khusus transaksi kasir toko &bull; Periode: {rangeLabel}</p>
          </div>

          <span className={`pos-dash-shift-pill ${activeShift ? 'open' : 'closed'}`}>
            {activeShift ? <Store size={13} /> : <Lock size={13} />}
            {loadingShifts
              ? 'MEMUAT SHIFT...'
              : activeShift
              ? `SHIFT AKTIF: ${activeShift.cashierName}`
              : 'SHIFT BELUM DIBUKA'}
          </span>
        </div>

        <div className="pos-dash-header-right">
          <div className="pos-dash-range-group">
            {[
              { id: 'today', label: 'Hari Ini' },
              { id: '7d', label: '7 Hari' },
              { id: '30d', label: '30 Hari' },
              { id: 'all', label: 'Semua' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pos-dash-range-btn ${range === item.id ? 'active' : ''}`}
                onClick={() => setRange(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button type="button" className="action-btn-outline" onClick={handleRefresh}>
            <RefreshCw size={15} /> Refresh
          </button>

          {!isCashier && (
            <button
              type="button"
              className="action-btn-primary"
              onClick={() => navigate('/admin/dashboard')}
              title="Buka Dashboard Admin (Global: Online + POS)"
            >
              <LayoutDashboard size={15} /> Dashboard Admin
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="pos-dash-kpi-grid">
        <div className="pos-dash-kpi-card">
          <div className="pos-dash-kpi-top">
            <span className="pos-dash-kpi-label">Penjualan POS</span>
            <div className="pos-dash-kpi-icon"><Wallet size={18} /></div>
          </div>
          <div className="pos-dash-kpi-value">{formatRupiah(metrics.totalRevenue)}</div>
          <div className="pos-dash-kpi-sub">{metrics.txCount} transaksi POS ({rangeLabel})</div>
        </div>

        <div className="pos-dash-kpi-card">
          <div className="pos-dash-kpi-top">
            <span className="pos-dash-kpi-label">Metode Bayar POS</span>
            <div className="pos-dash-kpi-icon blue"><CreditCard size={18} /></div>
          </div>
          <div className="pos-dash-payment-bars">
            <div>
              <div className="pos-dash-pay-row">
                <span>Cash</span>
                <span>{formatRupiah(metrics.cashTotal)} ({pct(metrics.cashTotal)}%)</span>
              </div>
              <div className="pos-dash-bar-track">
                <div className="pos-dash-bar-fill cash" style={{ width: `${pct(metrics.cashTotal)}%` }} />
              </div>
            </div>
            <div>
              <div className="pos-dash-pay-row">
                <span>QRIS</span>
                <span>{formatRupiah(metrics.qrisTotal)} ({pct(metrics.qrisTotal)}%)</span>
              </div>
              <div className="pos-dash-bar-track">
                <div className="pos-dash-bar-fill qris" style={{ width: `${pct(metrics.qrisTotal)}%` }} />
              </div>
            </div>
            <div>
              <div className="pos-dash-pay-row">
                <span>Ecommerce</span>
                <span>{formatRupiah(metrics.ecomTotal)} ({pct(metrics.ecomTotal)}%)</span>
              </div>
              <div className="pos-dash-bar-track">
                <div className="pos-dash-bar-fill ecom" style={{ width: `${pct(metrics.ecomTotal)}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="pos-dash-kpi-card">
          <div className="pos-dash-kpi-top">
            <span className="pos-dash-kpi-label">Item Terjual POS</span>
            <div className="pos-dash-kpi-icon green"><ShoppingBag size={18} /></div>
          </div>
          <div className="pos-dash-kpi-value">{metrics.totalItemsSold} pcs</div>
          <div className="pos-dash-kpi-sub">Rata-rata / nota: {formatRupiah(metrics.aov)}</div>
        </div>

        <div className="pos-dash-kpi-card">
          <div className="pos-dash-kpi-top">
            <span className="pos-dash-kpi-label">Laci Kasir (Shift)</span>
            <div className={`pos-dash-kpi-icon ${activeShift ? 'green' : 'red'}`}>
              {activeShift ? <Store size={18} /> : <Lock size={18} />}
            </div>
          </div>
          {activeShift ? (
            <>
              <div className="pos-dash-kpi-value">{formatRupiah(activeShift.summary?.expectedCash ?? activeShift.openingCash)}</div>
              <div className="pos-dash-kpi-sub">
                Kasir: {activeShift.cashierName} &bull; Modal {formatRupiah(activeShift.openingCash)}
              </div>
            </>
          ) : (
            <>
              <div className="pos-dash-kpi-value" style={{ fontSize: '22px' }}>BELUM DIBUKA</div>
              <button
                type="button"
                className="pos-dash-link-btn"
                style={{ textAlign: 'left' }}
                onClick={() => navigate('/admin/pos')}
              >
                Buka kasir di halaman POS &rarr;
              </button>
            </>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="pos-dash-main-grid">
        {/* Recent POS Transactions */}
        <div className="pos-dash-card">
          <div className="pos-dash-card-header">
            <h3><Clock size={17} /> Transaksi POS Terbaru</h3>
            <button
              type="button"
              className="pos-dash-link-btn"
              onClick={() => navigate('/admin/orders')}
            >
              Lihat Semua &rarr;
            </button>
          </div>

          <div className="pos-dash-table-wrap">
            <table className="pos-dash-table">
              <thead>
                <tr>
                  <th>Nota</th>
                  <th>Waktu</th>
                  <th>Customer</th>
                  <th>Bayar</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                </tr>
              </thead>
              <tbody>
                {posOrders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="pos-dash-empty">
                      Belum ada transaksi POS pada periode {rangeLabel}.
                    </td>
                  </tr>
                ) : (
                  posOrders.slice(0, 10).map((ord) => {
                    const methodKey = String(ord.paymentMethod || 'cash').toLowerCase();
                    const qty = (ord.items || []).reduce((s, i) => s + (Number(i.quantity) || 0), 0);
                    return (
                      <tr key={ord.id}>
                        <td style={{ fontWeight: 700, fontFamily: 'monospace' }}>
                          #{String(ord.id).slice(0, 8)}
                          <div style={{ fontSize: '10px', color: 'var(--admin-text-muted)', fontFamily: 'sans-serif' }}>
                            {qty} pcs
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>{formatDateTime(ord.date)}</td>
                        <td style={{ fontWeight: 600 }}>{ord.customerName || 'Offline Customer'}</td>
                        <td>
                          <span className={`pos-dash-badge ${methodKey}`}>
                            {ord.paymentMethod || 'CASH'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: 800, whiteSpace: 'nowrap' }}>
                          {formatRupiah(ord.total)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Side */}
        <div className="pos-dash-side-stack">
          {/* Top Products in POS */}
          <div className="pos-dash-card">
            <div className="pos-dash-card-header">
              <h3><Package size={17} /> Produk Terlaris POS</h3>
              <span style={{ fontSize: '11px', color: 'var(--admin-text-muted)', fontWeight: 700 }}>{rangeLabel}</span>
            </div>

            {metrics.topProducts.length === 0 ? (
              <div className="pos-dash-empty">Belum ada produk terjual di POS.</div>
            ) : (
              <div className="pos-dash-list">
                {metrics.topProducts.map((p, idx) => (
                  <div className="pos-dash-list-item" key={p.productId}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <span className="pos-dash-rank">{idx + 1}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13px', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.name}
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--admin-text-muted)' }}>
                          {p.sku || 'No SKU'} &bull; {p.qty} pcs
                        </div>
                      </div>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '13px', whiteSpace: 'nowrap', color: 'var(--admin-accent)' }}>
                      {formatRupiah(p.revenue)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Recent Shifts */}
          <div className="pos-dash-card">
            <div className="pos-dash-card-header">
              <h3><Store size={17} /> Riwayat Shift Terbaru</h3>
              {!isCashier && (
                <button
                  type="button"
                  className="pos-dash-link-btn"
                  onClick={() => navigate('/admin/reports')}
                >
                  Reports &rarr;
                </button>
              )}
            </div>

            {loadingShifts ? (
              <div className="pos-dash-empty">Memuat riwayat shift...</div>
            ) : recentShifts.length === 0 ? (
              <div className="pos-dash-empty">Belum ada riwayat shift kasir.</div>
            ) : (
              <div className="pos-dash-list">
                {recentShifts.slice(0, 5).map((s) => {
                  const isClosed = s.status === 'CLOSED';
                  const diff = Number(s.difference || 0);
                  const diffColor = diff === 0 ? '#059669' : diff > 0 ? '#2563eb' : '#dc2626';
                  return (
                    <div className="pos-dash-list-item" key={s.id}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <strong style={{ fontSize: '13px' }}>#{s.id} {s.cashierName}</strong>
                          <span className={`pos-dash-badge ${isClosed ? 'closed' : 'open'}`}>
                            {s.status}
                          </span>
                        </div>
                        <div style={{ fontSize: '11px', color: 'var(--admin-text-muted)', marginTop: '2px' }}>
                          Buka: {formatDateTime(s.openedAt)}
                          {isClosed && (
                            <span style={{ color: diffColor, fontWeight: 700 }}>
                              {' '}• Selisih {diff > 0 ? '+' : ''}{formatRupiah(diff)}
                            </span>
                          )}
                        </div>
                      </div>
                      {isClosed && (
                        <button
                          type="button"
                          className="action-btn-outline"
                          style={{ padding: '5px 9px', fontSize: '11px' }}
                          onClick={() => setReceiptShift(s)}
                          title="Cetak ulang nota closing"
                        >
                          <Printer size={13} /> Nota
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {receiptShift && (
        <ClosingReceiptModal
          isOpen={true}
          shift={receiptShift}
          onClose={() => setReceiptShift(null)}
        />
      )}
    </div>
  );
}
