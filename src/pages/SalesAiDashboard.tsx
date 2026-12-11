import React, { useEffect, useState } from 'react';
import { API_BASE_URL } from '../lib/api';
import { adminFetch } from '../lib/adminAuth';

interface SalesAiDashboardProps {
  businessId?: string;
}

export default function SalesAiDashboard({ businessId = '' }: SalesAiDashboardProps) {
  const [products, setProducts] = useState<Array<{ name: string; price: string; stock: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const loadProducts = async () => {
      if (!businessId) { setProducts([]); setLoading(false); setError(''); return; }
      setLoading(true); setError('');
      try {
        const response = await adminFetch(`${API_BASE_URL}/api/catalog?businessId=${encodeURIComponent(businessId)}`);
        if (!response.ok) throw new Error('The selected business catalog could not be loaded.');
        const data = await response.json() as Array<{ name: string; price: number; currency: string; stock: number }>;
        if (cancelled) return;
        setProducts((Array.isArray(data) ? data : []).slice(0, 4).map((product) => ({
            name: product.name,
            price: `${Number(product.price || 0).toLocaleString()} ${product.currency || 'UZS'}`,
            stock: String(product.stock || 0),
          })));
      } catch (loadError) {
        if (!cancelled) { setProducts([]); setError(loadError instanceof Error ? loadError.message : 'The selected business catalog could not be loaded.'); }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadProducts();
    return () => { cancelled = true; };
  }, [businessId]);

  return (
    <div style={{ padding: 32, fontFamily: 'Inter, sans-serif', background: '#07111c', color: '#e5eefc', minHeight: '100vh' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <h1 style={{ fontSize: 42, marginBottom: 8 }}>ZiyoTech Sales AI</h1>
        <p style={{ color: '#9bb8d3', fontSize: 18, marginBottom: 32 }}>
          {businessId ? `AI-powered sales assistant for ${businessId}.` : 'Select a business from the company manager to view its saved catalog.'}
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 24 }}>
          <div style={{ background: '#0a1628', border: '1px solid #1b2d45', borderRadius: 20, padding: 24 }}>
            <h2 style={{ marginTop: 0 }}>Live product catalog</h2>
            {error && <p role="alert" style={{ color: '#fca5a5' }}>{error}</p>}
            {loading && <p style={{ color: '#9bb8d3' }}>Loading saved products…</p>}
            {!loading && !error && businessId && products.length === 0 && <p style={{ color: '#9bb8d3' }}>No products have been added to this business yet.</p>}
            <div style={{ display: 'grid', gap: 14 }}>
              {products.map((product) => (
                <div key={product.name} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #183049', paddingBottom: 12 }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>{product.name}</div>
                    <div style={{ color: '#9bb8d3', fontSize: 13 }}>{product.price}</div>
                  </div>
                  <div style={{ background: '#142f48', borderRadius: 999, padding: '8px 12px', color: '#7dd3fc', fontSize: 12 }}>
                    Stock: {product.stock}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ background: '#0b1830', border: '1px solid #1d3554', borderRadius: 20, padding: 24 }}>
            <h2 style={{ marginTop: 0 }}>AI sales flow</h2>
            <ul style={{ color: '#cfe3ff', lineHeight: 1.8 }}>
              <li>Receives Telegram customer message</li>
              <li>Reads product catalog and pricing</li>
              <li>Recommends relevant products</li>
              <li>Collects lead contact info</li>
              <li>Escalates to salesperson when needed</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
