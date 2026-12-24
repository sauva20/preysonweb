import React, { useEffect, useState } from 'react';
import { getApiUrl } from '../../utils/apiConfig';
import './InvoiceModal.css';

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

export default function ClosingReceiptModal({ isOpen, onClose, shift }) {
  const [detailShift, setDetailShift] = useState(shift);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    setDetailShift(shift);
    if (!isOpen || !shift?.id) return;

    // Fetch itemized sold products if not already attached (e.g. when reprinting from Reports)
    if (!Array.isArray(shift.summary?.soldItems)) {
      let active = true;
      setLoadingDetail(true);
      fetch(`${getApiUrl()}/pos/shifts/${shift.id}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active && data?.shift) {
            setDetailShift(data.shift);
          }
        })
        .catch((err) => console.error('Failed to load shift detail:', err))
        .finally(() => {
          if (active) setLoadingDetail(false);
        });
      return () => {
        active = false;
      };
    }
  }, [isOpen, shift]);

  if (!isOpen || !detailShift) return null;

  const summary = detailShift.summary || {};
  const totalCashSales = Number(detailShift.totalCashSales ?? summary.totalCashSales ?? 0);
  const totalQrisSales = Number(detailShift.totalQrisSales ?? summary.totalQrisSales ?? 0);
  const totalEcommerceSales = Number(detailShift.totalEcommerceSales ?? summary.totalEcommerceSales ?? 0);
  const cashCount = summary.cashCount ?? null;
  const qrisCount = summary.qrisCount ?? null;
  const ecommerceCount = summary.ecommerceCount ?? null;
  const totalAllSales = totalCashSales + totalQrisSales + totalEcommerceSales;
  const totalCashIn = Number(detailShift.totalCashIn ?? summary.totalCashIn ?? 0);
  const totalCashOut = Number(detailShift.totalCashOut ?? summary.totalCashOut ?? 0);
  const openingCash = Number(detailShift.openingCash || 0);
  const expectedCash = Number(detailShift.expectedCash ?? summary.expectedCash ?? (openingCash + totalCashSales + totalCashIn - totalCashOut));
  const closingCash = Number(detailShift.closingCash || 0);
  const difference = Number(detailShift.difference ?? (closingCash - expectedCash));
  const transactionCount = Number(detailShift.transactionCount ?? summary.transactionCount ?? 0);
  const cashLogs = detailShift.cashLogs || [];
  const soldItems = Array.isArray(summary.soldItems) ? summary.soldItems : [];
  const totalItemsSold = Number(summary.totalItemsSold ?? soldItems.reduce((acc, i) => acc + (Number(i.quantity) || 0), 0));

  const diffLabel = difference === 0 ? 'COCOK' : difference > 0 ? 'LEBIH' : 'KURANG';

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="invoice-modal-backdrop" style={{ zIndex: 1600 }}>
      <div className="invoice-modal">
        <div id="printable-invoice" className="invoice-content">
          <div className="invoice-header">
            <img src="/images/logo_black.png" alt="PREYSON Logo" className="invoice-logo" />
            <h2>PREYSON</h2>
            <p style={{ fontWeight: 'bold', margin: '4px 0' }}>CLOSING HARIAN (Z-REPORT)</p>
            <p style={{ fontSize: '11px', margin: 0 }}>SHIFT #{detailShift.id}</p>
            <div className="divider"></div>
          </div>

          <div className="invoice-details">
            <p><strong>Kasir:</strong> {detailShift.cashierName}</p>
            <p><strong>Buka:</strong> {formatDateTime(detailShift.openedAt)}</p>
            <p><strong>Tutup:</strong> {formatDateTime(detailShift.closedAt)}</p>
            <p><strong>Transaksi:</strong> {transactionCount} nota ({totalItemsSold} pcs)</p>
          </div>

          <div className="divider"></div>

          <div className="invoice-totals" style={{ marginTop: 0, paddingTop: '4px' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '6px', fontSize: '12px' }}>
              DETAIL BARANG TERJUAL
            </div>
            {loadingDetail ? (
              <p style={{ fontSize: '11px', color: '#555', margin: '4px 0' }}>Memuat detail barang...</p>
            ) : soldItems.length === 0 ? (
              <p style={{ fontSize: '11px', color: '#555', margin: '4px 0' }}>Tidak ada barang terjual.</p>
            ) : (
              <>
                {soldItems.map((item, idx) => (
                  <div className="invoice-item-row" key={`${item.productId}-${item.size}-${idx}`} style={{ fontSize: '12px', marginBottom: '8px' }}>
                    <div style={{ flex: 1, paddingRight: '8px' }}>
                      <div style={{ fontWeight: 'bold' }}>{item.name}</div>
                      <div style={{ fontSize: '10px', color: '#555' }}>
                        Size: {item.size}{item.sku ? ` | ${item.sku}` : ''}
                      </div>
                      <div style={{ fontSize: '10px', color: '#333' }}>
                        {item.quantity}x @ {formatRupiah(item.unitPrice)}
                      </div>
                    </div>
                    <div style={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                      {formatRupiah(item.total)}
                    </div>
                  </div>
                ))}
                <div className="totals-row grand-total" style={{ fontSize: '12px', paddingTop: '6px', marginBottom: '4px' }}>
                  <span>Total Qty Terjual</span>
                  <span>{totalItemsSold} pcs</span>
                </div>
              </>
            )}
          </div>

          <div className="divider"></div>

          <div className="invoice-totals" style={{ marginTop: 0, paddingTop: '4px' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '6px', fontSize: '12px' }}>REKAP PENJUALAN</div>
            <div className="totals-row">
              <span>Cash{cashCount !== null ? ` (${cashCount} nota)` : ''}</span>
              <span>{formatRupiah(totalCashSales)}</span>
            </div>
            <div className="totals-row">
              <span>QRIS{qrisCount !== null ? ` (${qrisCount} nota)` : ''}</span>
              <span>{formatRupiah(totalQrisSales)}</span>
            </div>
            <div className="totals-row">
              <span>Ecommerce{ecommerceCount !== null ? ` (${ecommerceCount} nota)` : ''}</span>
              <span>{formatRupiah(totalEcommerceSales)}</span>
            </div>
            <div className="totals-row grand-total">
              <span>Total Penjualan</span>
              <span>{formatRupiah(totalAllSales)}</span>
            </div>
          </div>

          <div className="divider"></div>

          <div className="invoice-totals" style={{ marginTop: 0, paddingTop: '4px' }}>
            <div style={{ fontWeight: 'bold', marginBottom: '6px', fontSize: '12px' }}>REKAP UANG LACI</div>
            <div className="totals-row">
              <span>Modal Awal</span>
              <span>{formatRupiah(openingCash)}</span>
            </div>
            <div className="totals-row">
              <span>+ Penjualan Cash</span>
              <span>{formatRupiah(totalCashSales)}</span>
            </div>
            <div className="totals-row">
              <span>+ Kas Masuk</span>
              <span>{formatRupiah(totalCashIn)}</span>
            </div>
            <div className="totals-row">
              <span>- Kas Keluar</span>
              <span>{formatRupiah(totalCashOut)}</span>
            </div>
            <div className="totals-row grand-total">
              <span>Seharusnya</span>
              <span>{formatRupiah(expectedCash)}</span>
            </div>
            <div className="totals-row" style={{ fontWeight: 'bold' }}>
              <span>Uang Fisik</span>
              <span>{formatRupiah(closingCash)}</span>
            </div>
            <div className="totals-row" style={{ fontWeight: 'bold' }}>
              <span>Selisih ({diffLabel})</span>
              <span>{difference > 0 ? '+' : ''}{formatRupiah(difference)}</span>
            </div>
          </div>

          {cashLogs.length > 0 && (
            <>
              <div className="divider"></div>
              <div className="invoice-totals" style={{ marginTop: 0, paddingTop: '4px' }}>
                <div style={{ fontWeight: 'bold', marginBottom: '6px', fontSize: '12px' }}>
                  CATATAN KAS ({cashLogs.length})
                </div>
                {cashLogs.map((log) => (
                  <div className="invoice-item-row" key={log.id} style={{ fontSize: '12px', marginBottom: '6px' }}>
                    <div style={{ flex: 1, paddingRight: '8px' }}>
                      <div style={{ fontWeight: 'bold' }}>{log.note || (log.type === 'IN' ? 'Kas Masuk' : 'Kas Keluar')}</div>
                      <div style={{ fontSize: '10px', color: '#555' }}>
                        {new Date(log.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB • {log.type === 'IN' ? 'MASUK' : 'KELUAR'}
                      </div>
                    </div>
                    <div style={{ fontWeight: 'bold', whiteSpace: 'nowrap' }}>
                      {log.type === 'IN' ? '+' : '-'}{formatRupiah(log.amount)}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {(detailShift.openingNote || detailShift.closingNote) && (
            <>
              <div className="divider"></div>
              <div className="invoice-details" style={{ fontSize: '12px' }}>
                {detailShift.openingNote && <p><strong>Catatan Buka:</strong> {detailShift.openingNote}</p>}
                {detailShift.closingNote && <p><strong>Catatan Tutup:</strong> {detailShift.closingNote}</p>}
              </div>
            </>
          )}

          <div className="invoice-footer-message">
            <div className="divider"></div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '14px', marginBottom: '36px', fontSize: '11px' }}>
              <div style={{ textAlign: 'center', width: '45%' }}>
                <div>Kasir</div>
              </div>
              <div style={{ textAlign: 'center', width: '45%' }}>
                <div>Owner / SPV</div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', marginBottom: '12px' }}>
              <div style={{ textAlign: 'center', width: '45%' }}>({detailShift.cashierName})</div>
              <div style={{ textAlign: 'center', width: '45%' }}>(______________)</div>
            </div>
            <p className="font-bold" style={{ fontSize: '11px' }}>CLOSING SHIFT SELESAI</p>
            <p style={{ fontSize: '10px', color: '#555' }}>Dicetak: {new Date().toLocaleString('id-ID')}</p>
          </div>
        </div>

        <div className="invoice-actions">
          <button className="btn-close-invoice" onClick={onClose}>TUTUP</button>
          <button className="btn-print" onClick={handlePrint} disabled={loadingDetail}>
            {loadingDetail ? 'MEMUAT...' : 'PRINT CLOSING'}
          </button>
        </div>
      </div>
    </div>
  );
}
