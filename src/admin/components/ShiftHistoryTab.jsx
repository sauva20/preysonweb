import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Printer, Search, Wallet, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { getApiUrl } from '../../utils/apiConfig';
import ClosingReceiptModal from './ClosingReceiptModal';

const formatRupiah = (num) => `Rp ${Math.round(Number(num) || 0).toLocaleString('id-ID')}`;

const formatDateTime = (value) => {
  if (!value) return '-';
  return new Date(value).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function ShiftHistoryTab() {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedShift, setSelectedShift] = useState(null);

  const fetchShifts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${getApiUrl()}/pos/shifts`);
      if (!res.ok) throw new Error('Gagal memuat riwayat shift.');
      const data = await res.json();
      setShifts(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error loading shifts:', err);
      setError('Gagal memuat riwayat shift kasir. Pastikan backend API aktif.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchShifts();
  }, [fetchShifts]);

  const filteredShifts = shifts.filter((s) => {
    const matchesStatus = statusFilter === 'ALL' || s.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = !q ||
      String(s.cashierName || '').toLowerCase().includes(q) ||
      String(s.id || '').includes(q);
    return matchesStatus && matchesSearch;
  });

  const closedShifts = filteredShifts.filter((s) => s.status === 'CLOSED');
  const openCount = filteredShifts.filter((s) => s.status === 'OPEN').length;
  const totalSales = closedShifts.reduce(
    (sum, s) => sum + (Number(s.totalCashSales) || 0) + (Number(s.totalQrisSales) || 0) + (Number(s.totalEcommerceSales) || 0),
    0
  );
  const totalDiff = closedShifts.reduce((sum, s) => sum + (Number(s.difference) || 0), 0);

  return (
    <div className="tab-content">
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-icon"><Clock size={22} /></div>
          <div className="metric-info">
            <h3>Total Shift</h3>
            <p className="metric-value">{filteredShifts.length}</p>
            <span className="metric-sub">{openCount > 0 ? `${openCount} sedang buka` : 'Semua shift tertutup'}</span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon highlight"><Wallet size={22} /></div>
          <div className="metric-info">
            <h3>Total Penjualan (Closed)</h3>
            <p className="metric-value">{formatRupiah(totalSales)}</p>
            <span className="metric-sub">Cash + QRIS + Ecommerce</span>
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-icon">
            {totalDiff === 0 ? <CheckCircle2 size={22} color="#10b981" /> : <AlertTriangle size={22} color={totalDiff > 0 ? '#3b82f6' : '#ef4444'} />}
          </div>
          <div className="metric-info">
            <h3>Akumulasi Selisih</h3>
            <p className="metric-value" style={{ color: totalDiff === 0 ? '#10b981' : totalDiff > 0 ? '#3b82f6' : '#ef4444' }}>
              {totalDiff > 0 ? '+' : ''}{formatRupiah(totalDiff)}
            </p>
            <span className="metric-sub">{totalDiff === 0 ? 'Cocok' : totalDiff > 0 ? 'Lebih' : 'Kurang'}</span>
          </div>
        </div>
      </div>

      <div className="report-card" style={{ marginTop: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <h3 style={{ margin: 0 }}>Riwayat Buka / Tutup Kasir</h3>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'var(--admin-bg)', border: '1px solid var(--admin-border-dark)', borderRadius: '6px', padding: '6px 10px' }}>
              <Search size={15} color="var(--admin-text-muted)" />
              <input
                type="text"
                placeholder="Cari kasir / ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ background: 'none', border: 'none', outline: 'none', color: 'var(--admin-text)', fontSize: '13px', width: '150px' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              {['ALL', 'OPEN', 'CLOSED'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: statusFilter === st ? '1px solid var(--admin-accent)' : '1px solid var(--admin-border-dark)',
                    background: statusFilter === st ? 'var(--admin-accent)' : 'transparent',
                    color: statusFilter === st ? '#fff' : 'var(--admin-text-muted)',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {st === 'ALL' ? 'Semua' : st === 'OPEN' ? 'Buka' : 'Tutup'}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="action-btn-outline"
              onClick={fetchShifts}
              disabled={loading}
              style={{ padding: '6px 12px', fontSize: '12px' }}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        {error && (
          <div style={{ padding: '12px', borderRadius: '6px', background: 'rgba(239,68,68,0.1)', color: '#dc2626', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }}>
            {error}
          </div>
        )}

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--admin-border)', textAlign: 'left', color: 'var(--admin-text-muted)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                <th style={{ padding: '10px 8px' }}>Shift</th>
                <th style={{ padding: '10px 8px' }}>Kasir</th>
                <th style={{ padding: '10px 8px' }}>Waktu Buka</th>
                <th style={{ padding: '10px 8px' }}>Waktu Tutup</th>
                <th style={{ padding: '10px 8px' }}>Status</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Modal Awal</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Seharusnya</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Uang Fisik</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Selisih</th>
                <th style={{ padding: '10px 8px', textAlign: 'center' }}>Nota</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ padding: '24px', textAlign: 'center', color: 'var(--admin-text-muted)' }}>
                    Memuat riwayat shift...
                  </td>
                </tr>
              ) : filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ padding: '24px', textAlign: 'center', color: 'var(--admin-text-muted)' }}>
                    Belum ada riwayat buka / tutup shift kasir.
                  </td>
                </tr>
              ) : (
                filteredShifts.map((shift) => {
                  const isClosed = shift.status === 'CLOSED';
                  const diff = Number(shift.difference || 0);
                  const diffColor = diff === 0 ? '#059669' : diff > 0 ? '#2563eb' : '#dc2626';
                  return (
                    <tr key={shift.id} style={{ borderBottom: '1px solid var(--admin-border)' }}>
                      <td style={{ padding: '12px 8px', fontWeight: 700 }}>#{shift.id}</td>
                      <td style={{ padding: '12px 8px', fontWeight: 600 }}>
                        {shift.cashierName}
                        {shift.cashLogs?.length > 0 && (
                          <div style={{ fontSize: '11px', color: 'var(--admin-text-muted)', fontWeight: 500 }}>
                            {shift.cashLogs.length} catatan kas
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>{formatDateTime(shift.openedAt)}</td>
                      <td style={{ padding: '12px 8px', whiteSpace: 'nowrap' }}>{isClosed ? formatDateTime(shift.closedAt) : '-'}</td>
                      <td style={{ padding: '12px 8px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: 800,
                            background: isClosed ? 'rgba(100,116,139,0.14)' : 'rgba(16,185,129,0.14)',
                            color: isClosed ? '#64748b' : '#059669'
                          }}
                        >
                          {isClosed ? 'CLOSED' : 'OPEN'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>{formatRupiah(shift.openingCash)}</td>
                      <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>{isClosed ? formatRupiah(shift.expectedCash) : '-'}</td>
                      <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700 }}>{isClosed ? formatRupiah(shift.closingCash) : '-'}</td>
                      <td style={{ padding: '12px 8px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700, color: isClosed ? diffColor : 'inherit' }}>
                        {isClosed ? `${diff > 0 ? '+' : ''}${formatRupiah(diff)}` : '-'}
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'center' }}>
                        {isClosed ? (
                          <button
                            type="button"
                            className="action-btn-outline"
                            onClick={() => setSelectedShift(shift)}
                            style={{ padding: '5px 10px', fontSize: '12px' }}
                            title="Lihat & cetak ulang nota closing"
                          >
                            <Printer size={13} /> Nota
                          </button>
                        ) : (
                          <span style={{ fontSize: '11px', color: 'var(--admin-text-muted)' }}>Aktif</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedShift && (
        <ClosingReceiptModal
          isOpen={true}
          shift={selectedShift}
          onClose={() => setSelectedShift(null)}
        />
      )}
    </div>
  );
}
