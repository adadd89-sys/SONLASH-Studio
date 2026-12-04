import { useMemo, useState } from 'react';

type Tab = 'home' | 'booking' | 'portfolio' | 'profile';
const services = [
  { title: 'Классическое наращивание', duration: '1 ч 30 мин', price: 'Стоимость уточняется' },
  { title: 'Объём 2D', duration: '1 ч 45 мин', price: 'Стоимость уточняется' },
  { title: 'Объём 3D', duration: '2 ч', price: 'Стоимость уточняется' },
  { title: 'Мокрый эффект', duration: '1 ч 45 мин', price: 'Стоимость уточняется' },
  { title: 'Снятие', duration: '30 мин', price: 'Стоимость уточняется' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const tgUser = useMemo(() => {
    try {
      const raw = window.Telegram?.WebApp.initData;
      const user = new URLSearchParams(raw ?? '').get('user');
      return user ? JSON.parse(user) as { first_name?: string; username?: string } : null;
    } catch { return null; }
  }, []);
  return <main className="app-shell">
    <header className="topbar">
      <div className="brand-mark">S</div>
      <div><div className="eyebrow">LASH ARTIST</div><div className="brand">SONLASH <span>Studio</span></div></div>
      <div className="avatar">{(tgUser?.first_name ?? 'S').slice(0, 1).toUpperCase()}</div>
    </header>
    <section className="hero">
      <div className="eyebrow">YOUR BEAUTY MOMENT</div>
      <h1>Взгляд,<br/><em>который говорит</em></h1>
      <p>Подчеркнём твою естественную красоту. Выбери удобное время — остальное мы берём на себя.</p>
      <button className="primary" onClick={() => setTab('booking')}>Записаться <span>↗</span></button>
      <div className="hero-note">Индивидуальный подход · Бережная работа</div>
    </section>
    <section className="section">
      <div className="section-heading"><div><div className="eyebrow">SIGNATURE SERVICES</div><h2>Популярные услуги</h2></div><button className="small-link" onClick={() => setTab('booking')}>Все услуги ↗</button></div>
      <div className="service-list">{services.slice(0, 3).map((s, i) => <article className="service-card" key={s.title}>
        <div className="service-index">0{i + 1}</div><div className="service-info"><h3>{s.title}</h3><p>{s.duration}</p></div><strong>{s.price}</strong>
      </article>)}</div>
    </section>
    {tab === 'booking' && <section className="section booking-panel">
      <div className="eyebrow">ONLINE BOOKING</div><h2>Выбери свою услугу</h2>
      <p className="muted">Это демонстрационный экран. Живой календарь и отправку заявок подключим следующим этапом.</p>
      {services.map(s => <div className="service-card" key={s.title}><div className="service-info"><h3>{s.title}</h3><p>{s.duration}</p></div><strong>{s.price}</strong></div>)}
    </section>}
    <nav className="tabbar">{([['home','Главная','⌂'],['booking','Запись','＋'],['portfolio','Работы','♡'],['profile','Профиль','○']] as const).map(([id,label,icon]) =>
      <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}><span>{icon}</span>{label}</button>)}</nav>
  </main>;
}
