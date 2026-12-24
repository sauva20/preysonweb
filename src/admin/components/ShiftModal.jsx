import React, { useState, useEffect } from 'react';
import { X, Store, ArrowDownCircle, ArrowUpCircle, Lock, Wallet } from 'lucide-react';
import './ShiftModal.css';

const formatRupiah = (num) => `Rp ${Math.round(Number(num) || 0).toLocaleString('id-ID')}`;

export default function ShiftModal({
  isOpen,
  mode = 'open', // 'open' | 'cashlog' | 'close'
  shift = null,
  defaultCashierName = '',
  isSubmitting = false,
  onClose,
  onOpenShift,
  onAddCashLog,
  onCloseShift
}) {
  const [cashierName, setCashierName] = useState(defaultCashierName || '');
  const [openingCash, setOpeningCash] = useState('');
  const [openingNote, setOpeningNote] = useState('');

  const [logType, setLogType] = useState('OUT');
  const [logAmount, setLogAmount] = useState('');
  const [logNote, setLogNote] = useState('');

  const [closingCash, setClosingCash] = useState('');
  const [closingNote, setClosingNote] = useState('');

  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setError('');
      if (mode === 'open') {
        setCashierName(defaultCashierName || '');
        setOpeningCash('');
        setOpeningNote('');
      } else if (mode === 'cashlog') {
        setLogType('OUT');
        setLogAmount('');
        setLogNote('');
      } else if (mode === 'close') {
        setClosingCash('');
        setClosingNote('');
      }
    }
  }, [isOpen, mode, defaultCashierName]);

  if (!isOpen) return null;

  const summary = shift?.summary || {
    totalCashSales: shift?.totalCashSales || 0,
    totalQrisSales: shift?.totalQrisSales || 0,
    totalEcommerceSales: shift?.totalEcommerceSales || 0,
    totalCashIn: shift?.totalCashIn || 0,
    totalCashOut: shift?.totalCashOut || 0,
    transactionCount: shift?.transactionCount || 0,
    expectedCash: Number(shift?.openingCash || 0)
  };

  const parsedClosingCash = closingCash === '' ? null : Number(closingCash);
  const diffValue = parsedClosingCash === null ? 0 : parsedClosingCash - summary.expectedCash;
  const diffStatus = diffValue === 0 ? 'match' : (diffValue > 0 ? 'over' : 'short');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      if (mode === 'open') {
        if (!cashierName.trim()) {
          setError('Nama kasir wajib diisi.');
          return;
        }
        await onOpenShift({
          cashierName: cashierName.trim(),
          openingCash: Number(openingCash) || 0,
          openingNote: openingNote.trim()
        });
      } else if (mode === 'cashlog') {
        const amt = Number(logAmount);
        if (!amt || amt <= 0) {
          setError('Nominal kas harus lebih dari 0.');
          return;
        }
        if (!logNote.trim()) {
          setError('Keterangan wajib diisi agar mudah dicek saat tutup shift.');
          return;
        }
        await onAddCashLog({
          type: logType,
          amount: amt,
          note: logNote.trim()
        });
        setLogAmount('');
        setLogNote('');
      } else if (mode === 'close') {
        if (closingCash === '' || isNaN(Number(closingCash))) {
          setError('Masukkan total uang fisik di laci kasir.');
          return;
        }
        await onCloseShift({
          closingCash: Number(closingCash) || 0,
          closingNote: closingNote.trim()
        });
      }
    } catch (err) {
      setError(err?.message || 'Terjadi kesalahan, silakan coba lagi.');
    }
  };

  const onlyDigits = (val) => val.replace(/[^\d]/g, '');

  const openedTime = shift?.openedAt
    ? new Date(shift.openedAt).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '-';

  return (
    <div className="shift-modal-overlay" onClick={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <form className="shift-modal-card" onSubmit={handleSubmit}>
        <div className="shift-modal-header">
          <div className="shift-modal-title-wrap">
            <div className={`shift-modal-icon ${mode === 'close' ? 'close-mode' : mode === 'cashlog' ? 'cash-mode' : ''}`}>
              {mode === 'open' && <Store size={22} />}
              {mode === 'cashlog' && <Wallet size={22} />}
              {mode === 'close' && <Lock size={22} />}
            </div>
            <div>
              <h2>
                {mode === 'open' && 'BUKA SHIFT KASIR'}
                {mode === 'cashlog' && 'KAS MASUK / KELUAR'}
                {mode === 'close' && 'TUTUP SHIFT KASIR'}
              </h2>
              <p>
                {mode === 'open' && 'Masukkan nama kasir & modal awal uang di laci.'}
                {mode === 'cashlog' && `Shift aktif: ${shift?.cashierName || '-'} (buka ${openedTime})`}
                {mode === 'close' && `Rekap shift ${shift?.cashierName || '-'} • Buka ${openedTime}`}
              </p>
            </div>
          </div>
          {onClose && (
            <button type="button" className="shift-modal-close" onClick={onClose} aria-label="Tutup">
              <X size={20} />
            </button>
          )}
        </div>

        <div className="shift-modal-body">
          {mode === 'open' && (
            <div className="shift-alert-banner">
              Toko / shift kasir belum dibuka. Anda belum bisa memilih produk atau melakukan transaksi sebelum membuka shift.
            </div>
          )}

          {error && <div className="shift-error-banner">{error}</div>}

          {mode === 'open' && (
            <>
              <div className="shift-field">
                <label>Nama Kasir</label>
                <input
                  type="text"
                  placeholder="Contoh: Budi / Siti"
                  value={cashierName}
                  onChange={(e) => setCashierName(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className="shift-field">
                <label>Modal Awal / Uang Kasir di Laci</label>
                <div className="shift-currency-input">
                  <span className="shift-currency-prefix">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={openingCash ? Number(openingCash).toLocaleString('id-ID') : ''}
                    onChange={(e) => setOpeningCash(onlyDigits(e.target.value))}
                  />
                </div>
              </div>

              <div className="shift-field">
                <label>Catatan Buka Toko (Opsional)</label>
                <textarea
                  rows={2}
                  placeholder="Misal: pecahan kembalian lengkap, laci dicek..."
                  value={openingNote}
                  onChange={(e) => setOpeningNote(e.target.value)}
                />
              </div>
            </>
          )}

          {mode === 'cashlog' && (
            <>
              <div className="shift-type-toggle">
                <button
                  type="button"
                  className={`shift-type-btn ${logType === 'IN' ? 'active in' : ''}`}
                  onClick={() => setLogType('IN')}
                >
                  <ArrowDownCircle size={17} /> Kas Masuk
                </button>
                <button
                  type="button"
                  className={`shift-type-btn ${logType === 'OUT' ? 'active out' : ''}`}
                  onClick={() => setLogType('OUT')}
                >
                  <ArrowUpCircle size={17} /> Kas Keluar
                </button>
              </div>

              <div className="shift-field">
                <label>Nominal</label>
                <div className="shift-currency-input">
                  <span className="shift-currency-prefix">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={logAmount ? Number(logAmount).toLocaleString('id-ID') : ''}
                    onChange={(e) => setLogAmount(onlyDigits(e.target.value))}
                    autoFocus
                  />
                </div>
              </div>

              <div className="shift-field">
                <label>Keterangan / Catatan</label>
                <input
                  type="text"
                  placeholder={logType === 'OUT' ? 'Misal: beli lakban, air galon, ongkir...' : 'Misal: tambahan modal kembalian...'}
                  value={logNote}
                  onChange={(e) => setLogNote(e.target.value)}
                />
              </div>

              {shift?.cashLogs && shift.cashLogs.length > 0 && (
                <div className="shift-field">
                  <label>Catatan Shift Ini ({shift.cashLogs.length})</label>
                  <div className="shift-logs-list">
                    {shift.cashLogs.map((log) => (
                      <div className="shift-log-item" key={log.id}>
                        <div className="shift-log-meta">
                          <span className="shift-log-note">{log.note || (log.type === 'IN' ? 'Kas Masuk' : 'Kas Keluar')}</span>
                          <span className="shift-log-time">
                            {new Date(log.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                          </span>
                        </div>
                        <span className={`shift-log-amount ${String(log.type).toLowerCase()}`}>
                          {log.type === 'IN' ? '+' : '-'}{formatRupiah(log.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {mode === 'close' && (
            <>
              <div className="shift-summary-box">
                <div className="shift-summary-row">
                  <span>Nama Kasir</span>
                  <strong>{shift?.cashierName}</strong>
                </div>
                <div className="shift-summary-row">
                  <span>Modal Awal</span>
                  <strong>{formatRupiah(shift?.openingCash)}</strong>
                </div>
                <div className="shift-summary-row">
                  <span>Penjualan Cash ({summary.transactionCount} transaksi total)</span>
                  <strong>+ {formatRupiah(summary.totalCashSales)}</strong>
                </div>
                <div className="shift-summary-row">
                  <span>Kas Masuk</span>
                  <strong>+ {formatRupiah(summary.totalCashIn)}</strong>
                </div>
                <div className="shift-summary-row">
                  <span>Kas Keluar</span>
                  <strong>- {formatRupiah(summary.totalCashOut)}</strong>
                </div>
                <div className="shift-summary-row highlight">
                  <span>Uang Kasir Seharusnya</span>
                  <strong>{formatRupiah(summary.expectedCash)}</strong>
                </div>
                <div className="shift-summary-row" style={{ marginTop: '4px', fontSize: '12px' }}>
                  <span>Non-Tunai • QRIS</span>
                  <strong>{formatRupiah(summary.totalQrisSales)}</strong>
                </div>
                <div className="shift-summary-row" style={{ fontSize: '12px' }}>
                  <span>Non-Tunai • Ecommerce</span>
                  <strong>{formatRupiah(summary.totalEcommerceSales)}</strong>
                </div>
              </div>

              {shift?.cashLogs && shift.cashLogs.length > 0 && (
                <div className="shift-field">
                  <label>Riwayat Catatan Kas ({shift.cashLogs.length})</label>
                  <div className="shift-logs-list">
                    {shift.cashLogs.map((log) => (
                      <div className="shift-log-item" key={log.id}>
                        <div className="shift-log-meta">
                          <span className="shift-log-note">{log.note || (log.type === 'IN' ? 'Kas Masuk' : 'Kas Keluar')}</span>
                          <span className="shift-log-time">
                            {new Date(log.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                          </span>
                        </div>
                        <span className={`shift-log-amount ${String(log.type).toLowerCase()}`}>
                          {log.type === 'IN' ? '+' : '-'}{formatRupiah(log.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="shift-field">
                <label>Total Uang Fisik di Laci Saat Ini</label>
                <div className="shift-currency-input">
                  <span className="shift-currency-prefix">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={closingCash ? Number(closingCash).toLocaleString('id-ID') : ''}
                    onChange={(e) => setClosingCash(onlyDigits(e.target.value))}
                    autoFocus
                    required
                  />
                </div>
              </div>

              {parsedClosingCash !== null && (
                <div className={`shift-diff-box ${diffStatus}`}>
                  <span>
                    Selisih ({diffStatus === 'match' ? 'Cocok' : diffStatus === 'over' ? 'Lebih' : 'Kurang'})
                  </span>
                  <span>
                    {diffValue > 0 ? '+' : ''}{formatRupiah(diffValue)}
                  </span>
                </div>
              )}

              <div className="shift-field">
                <label>Catatan Tutup Toko (Opsional)</label>
                <textarea
                  rows={2}
                  placeholder="Catatan tambahan dari kasir saat penutupan..."
                  value={closingNote}
                  onChange={(e) => setClosingNote(e.target.value)}
                />
              </div>
            </>
          )}
        </div>

        <div className="shift-modal-footer">
          {onClose && (
            <button type="button" className="shift-btn-secondary" onClick={onClose} disabled={isSubmitting}>
              Batal
            </button>
          )}
          <button
            type="submit"
            className={`shift-btn-primary ${mode === 'close' ? 'danger' : ''}`}
            disabled={isSubmitting}
          >
            {isSubmitting
              ? 'Memproses...'
              : mode === 'open'
              ? 'Buka Shift Kasir'
              : mode === 'cashlog'
              ? 'Simpan Catatan Kas'
              : 'Tutup Shift Sekarang'}
          </button>
        </div>
      </form>
    </div>
  );
}
