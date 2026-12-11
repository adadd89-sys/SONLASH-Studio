import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();

const syncTelegramViewport = () => {
  const height = tg?.viewportHeight || tg?.viewportStableHeight || window.innerHeight;
  document.documentElement.style.setProperty('--tg-viewport-height', height + 'px');
};
syncTelegramViewport();
tg?.onEvent('viewportChanged', syncTelegramViewport);
tg?.onEvent('viewportStable', syncTelegramViewport);
window.addEventListener('resize', syncTelegramViewport);

class RootErrorBoundary extends React.Component<React.PropsWithChildren, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  render() {
    if (this.state.error) {
      return <main style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,background:'#f8f5f2',color:'#403431',fontFamily:'Arial,sans-serif'}}>
        <section style={{maxWidth:440,background:'#fffdfa',padding:24,borderRadius:14,border:'1px solid #eee5df'}}>
          <div style={{fontSize:28,color:'#a77d73'}}>SONLASH</div>
          <h1 style={{fontSize:20}}>Не удалось открыть студию</h1>
          <p style={{fontSize:14,color:'#8b7770'}}>Приложение столкнулось с ошибкой. Обнови страницу чуть позже.</p>
          <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:11,color:'#9a6258'}}>{this.state.error}</pre>
          <button onClick={() => window.location.reload()} style={{border:0,borderRadius:24,padding:'12px 18px',background:'#76564f',color:'#fff'}}>Перезагрузить</button>
        </section>
      </main>;
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (root) ReactDOM.createRoot(root).render(<React.StrictMode><RootErrorBoundary><App /></RootErrorBoundary></React.StrictMode>);
