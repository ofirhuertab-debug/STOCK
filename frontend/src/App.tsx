import { useState } from 'react';
import { LayoutDashboard, Boxes, AlertTriangle, ClipboardList, Activity } from 'lucide-react';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import History from './pages/History';
import { ToastProvider } from './ui';
import type { Product } from './types';

type Page = 'dashboard' | 'products' | 'low' | 'history';
const NAV: { id: Page; label: string; icon: typeof Boxes }[] = [
  { id: 'dashboard', label: 'Panel', icon: LayoutDashboard },
  { id: 'products', label: 'Productos', icon: Boxes },
  { id: 'low', label: 'Stock bajo', icon: AlertTriangle },
  { id: 'history', label: 'Historial', icon: ClipboardList },
];

export default function App() {
  const [page, setPage] = useState<Page>('dashboard');
  const [tick, setTick] = useState(0);
  const [historyProduct, setHistoryProduct] = useState<string | undefined>();
  const bump = () => setTick((t) => t + 1);
  const go = (p: Page) => { if (p !== 'history') setHistoryProduct(undefined); setPage(p); };
  const title = NAV.find((n) => n.id === page)!.label;

  return (
    <ToastProvider>
      <div className="min-h-screen lg:flex">
        <aside className="hidden w-64 shrink-0 flex-col bg-brand-900 p-5 text-white lg:flex">
          <div className="mb-8 flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500"><Activity size={22} /></div>
            <span className="text-xl font-extrabold tracking-tight">STOCKPULSE</span>
          </div>
          <nav className="flex flex-col gap-1">
            {NAV.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${page === id ? 'bg-brand-500 text-white' : 'text-blue-100 hover:bg-white/10'}`}>
                <Icon size={19} />{label}
              </button>
            ))}
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
          <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-8">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500 text-white lg:hidden"><Activity size={18} /></div>
            <span className="font-extrabold text-brand-900 lg:hidden">STOCKPULSE</span>
            <span className="hidden text-sm font-semibold text-slate-500 lg:inline">{title}</span>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8">
            {page === 'dashboard' && <Dashboard tick={tick} go={(p) => go(p)} />}
            {page === 'products' && <Products mode="all" tick={tick} onChanged={bump} onHistory={(p: Product) => { setHistoryProduct(p.id); setPage('history'); }} />}
            {page === 'low' && <Products mode="low" tick={tick} onChanged={bump} onHistory={(p: Product) => { setHistoryProduct(p.id); setPage('history'); }} />}
            {page === 'history' && <History tick={tick} initialProductId={historyProduct} />}
          </main>
        </div>

        <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white lg:hidden">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${page === id ? 'text-brand-600' : 'text-slate-500'}`}>
              <Icon size={20} />{label}
            </button>
          ))}
        </nav>
      </div>
    </ToastProvider>
  );
}
