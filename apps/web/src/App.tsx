import { useEffect, useMemo, useState } from 'react';

type Page = 'home' | 'services' | 'booking' | 'bookings' | 'appointments' | 'portfolio' | 'reviews' | 'profile' | 'dashboard' | 'calendar' | 'clients' | 'settings';
type Role = 'client' | 'master';

type ServiceCard = { id: string; name: string; detail: string; duration: string; price: number; tag: string; active?: boolean };
const servicePhotos: Record<string,string> = {
  classic: 'https://images.squarespace-cdn.com/content/v1/5c5caf0fd86cc973de4a6696/1591295098749-52EOP7MQGEWIOHB76LTS/LiljaSet.jpg',
  '2d': 'https://www.tufishop.com.ua/images/thumbnails/500/500/detailed/211/%D0%A0%D0%B5%D1%81%D0%BD%D0%B8%D1%86%D1%8B_2D_10.webp',
  '3d': 'https://xxllashes.com/cdn/shop/products/3DLashesknotfree_2_c04076a1-16c6-4731-bed8-222a393808cb.jpg?v=1712391487&width=900',
  wet: 'https://cdn.shopify.com/s/files/1/0733/3842/1541/files/wet-look-lashes_1c184352-098f-4aee-bd93-2912370bb691.jpg?v=1716740449',
  remove: 'https://bioserva.cl/cdn/shop/files/extensiones_de_pestanas_mini_volumen_soft.jpg?v=1732313383&width=900',
};
const services: ServiceCard[] = [
  { id: 'classic', name: 'Классика', detail: 'Естественный выразительный взгляд', duration: '1 ч 30 мин', price: 2500, tag: 'NATURAL' },
  { id: '2d', name: 'Объём 2D', detail: 'Мягкий объём и воздушность', duration: '1 ч 45 мин', price: 2900, tag: 'POPULAR' },
  { id: '3d', name: 'Объём 3D', detail: 'Более яркий и насыщенный эффект', duration: '2 ч', price: 3300, tag: 'VOLUME' },
  { id: 'wet', name: 'Мокрый эффект', detail: 'Текстурные выразительные лучики', duration: '1 ч 45 мин', price: 3100, tag: 'TREND' },
  { id: 'remove', name: 'Снятие', detail: 'Бережное снятие без повреждений', duration: '30 мин', price: 500, tag: 'CARE' },
];
const navClient: { id: Page; label: string; icon: string }[] = [
  { id: 'home', label: 'Главная', icon: '⌂' }, { id: 'services', label: 'Услуги', icon: '✧' },
  { id: 'booking', label: 'Запись', icon: '＋' }, { id: 'appointments', label: 'Мои записи', icon: '▤' },
  { id: 'profile', label: 'Профиль', icon: '○' },
];
const navMaster: { id: Page; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Обзор', icon: '⌂' }, { id: 'bookings', label: 'Записи', icon: '▤' }, { id: 'calendar', label: 'Календарь', icon: '▦' },
  { id: 'clients', label: 'Клиенты', icon: '♧' }, { id: 'services', label: 'Услуги', icon: '✧' }, { id: 'reviews', label: 'Отзывы', icon: '☆' },
  { id: 'settings', label: 'Ещё', icon: '•••' },
];
type ApiService = { id: string; name: string; description: string | null; price_minor: number; currency: string; duration_minutes: number };
type ApiAppointment = { id: string; starts_at: string; status: string; price_minor_snapshot: number; duration_minutes_snapshot: number; service_name: string; first_name?: string | null; username?: string | null; phone_snapshot?: string | null; comment?: string | null };
type AvailabilitySlot = { time: string; startsAt: string };
type AvailabilityDay = { date: string; available: boolean; slots: AvailabilitySlot[] };
type WorkingDay = { weekday:number; startTime:string; endTime:string; isWorking:boolean };
type ApiReview = {id:string;rating:number;comment:string|null;status?:string;first_name:string|null;service_name:string;created_at:number};
function moscowDateKey(date = new Date()): string {
  // Moscow is UTC+3 year-round. Avoid locale-dependent date parsing in iOS WebKit.
  const value = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return value.toISOString().slice(0, 10);
}
function parseApiDate(value: unknown): Date | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const date = new Date(typeof value === 'number' && value < 100000000000 ? value * 1000 : value);
  return Number.isFinite(date.getTime()) ? date : null;
}
function moscowDateKeyFromApi(value: unknown): string {
  const date = parseApiDate(value);
  return date ? moscowDateKey(date) : '';
}
function safeDateLabel(value: unknown, options: Intl.DateTimeFormatOptions): string {
  const date = parseApiDate(value);
  return date ? new Intl.DateTimeFormat('ru-RU', { ...options, timeZone: 'Europe/Moscow' }).format(date) : '—';
}
function shiftDate(date: string, days: number): string {
  const value = new Date(date + 'T12:00:00Z');
  if (!Number.isFinite(value.getTime())) return moscowDateKey();
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0,10);
}
function mondayGridStart(month: string): string {
  const first = month + '-01';
  const weekday = new Date(first + 'T12:00:00Z').getUTCDay();
  return shiftDate(first, -((weekday + 6) % 7));
}
const money = (n: number) => new Intl.NumberFormat('ru-RU').format(n) + ' ₽';

function Eyebrow({ children }: { children: React.ReactNode }) { return <div className="eyebrow">{children}</div>; }
function Heading({ overline, title, note }: { overline: string; title: string; note?: string }) {
  return <div className="page-heading"><Eyebrow>{overline}</Eyebrow><h1>{title}</h1>{note && <p>{note}</p>}</div>;
}
function App() {
  const [page, setPage] = useState<Page>('home');
  const [appLoading, setAppLoading] = useState(true);
  const [serviceCatalog, setServiceCatalog] = useState(services);
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [reviews, setReviews] = useState<ApiReview[]>([]);
  const [reviewAppointmentId, setReviewAppointmentId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [calendarAppointments, setCalendarAppointments] = useState<ApiAppointment[]>([]);
  const [apiReady, setApiReady] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => setAppLoading(false), 1700); return () => window.clearTimeout(timer); }, []);
  const [apiMessage, setApiMessage] = useState('');
  const [savingBooking, setSavingBooking] = useState(false);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [appointmentBusy, setAppointmentBusy] = useState<string | null>(null);
  const [calendarFocus, setCalendarFocus] = useState(moscowDateKey());
  const [workingHours, setWorkingHours] = useState<WorkingDay[]>(Array.from({length:7},(_,weekday)=>({weekday,startTime:'10:00',endTime:'19:00',isWorking:weekday!==0})));
  const [savingHours, setSavingHours] = useState(false);
  const [phone, setPhone] = useState('');
  const [bookingConsent, setBookingConsent] = useState(false);
  const [comment, setComment] = useState('');
  const [role, setRole] = useState<Role>('client');
  const [selectedService, setSelectedService] = useState('2d');
  const [selectedDate, setSelectedDate] = useState(moscowDateKey());
  const [calendarMonth, setCalendarMonth] = useState(moscowDateKey().slice(0,7) + '-01');
  const [availability, setAvailability] = useState<Record<string, AvailabilityDay>>({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [selectedTime, setSelectedTime] = useState('');
  const [bookingDone, setBookingDone] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const user = useMemo(() => {
    try {
      const raw = window.Telegram?.WebApp.initData;
      const parsed = raw ? new URLSearchParams(raw).get('user') : null;
      return parsed ? JSON.parse(parsed) as { first_name?: string; username?: string } : null;
    } catch { return null; }
  }, []);
  const currentService = serviceCatalog.find(s => s.id === selectedService) ?? serviceCatalog[1];
  const initData = window.Telegram?.WebApp.initData ?? '';
  const calendarDates = useMemo(() => Array.from({length:42}, (_,i) => shiftDate(mondayGridStart(calendarMonth), i)), [calendarMonth]);
  const selectedSlot = availability[selectedDate]?.slots.find(slot => slot.time === selectedTime);
  const weekStart = shiftDate(calendarFocus, -((new Date(calendarFocus+'T12:00:00Z').getUTCDay()+6)%7));
  const weekDates = Array.from({length:7},(_,i)=>shiftDate(weekStart,i));
  const clientRows = useMemo(() => { const map = new Map<string,{name:string;phone:string;last:string;count:number}>(); for(const item of appointments){const key=item.phone_snapshot||item.first_name||item.id;const old=map.get(key);const date=item.starts_at;if(old){old.count++;if(date>old.last)old.last=date;}else map.set(key,{name:item.first_name||'Клиент',phone:item.phone_snapshot||'—',last:date,count:1});}return Array.from(map.values()).sort((a,b)=>b.last.localeCompare(a.last));},[appointments]);
  const todayKey=moscowDateKey();
  const monthKey=todayKey.slice(0,7);
  const todayAppointments=appointments.filter(item=>moscowDateKeyFromApi(item.starts_at)===todayKey && ['pending','confirmed'].includes(item.status)).length;
  const activeAppointmentCount=appointments.filter(item=>['pending','confirmed'].includes(item.status)&&new Date(item.starts_at).getTime()>=Date.now()).length;
  const monthRevenue=appointments.filter(item=>item.status==='completed' && moscowDateKeyFromApi(item.starts_at).startsWith(monthKey)).reduce((sum,item)=>sum+item.price_minor_snapshot,0)/100;
  useEffect(() => {
    const slots = availability[selectedDate]?.slots ?? [];
    if (!slots.some(slot => slot.time === selectedTime)) setSelectedTime(slots[0]?.time ?? '');
  }, [selectedDate, availability, selectedTime]);
  useEffect(() => {
    let active = true;
    const loadAvailability = async () => {
      setAvailabilityLoading(true);
      try {
        const from = mondayGridStart(calendarMonth);
        const response = await fetch('/api/availability?serviceId=' + encodeURIComponent(selectedService) + '&from=' + from + '&days=42');
        if (!response.ok) throw new Error('Не удалось загрузить свободное время.');
        const data = await response.json() as { days?: AvailabilityDay[] };
        if (!active) return;
        const next = Object.fromEntries((data.days ?? []).map(day => [day.date, day]));
        setAvailability(next);
        setSelectedDate(current => {
          if (next[current]?.slots.length) return current;
          const first = (data.days ?? []).find(day => day.slots.length > 0);
          return first?.date ?? current;
        });
      } catch (error) {
        if (active) setApiMessage(error instanceof Error ? error.message : 'Ошибка загрузки календаря.');
      } finally {
        if (active) setAvailabilityLoading(false);
      }
    };
    void loadAvailability();
    return () => { active = false; };
  }, [calendarMonth, selectedService]);

  useEffect(() => {
    if(role!=='master'||!initData) return;
    let active=true;
    fetch('/api/admin/services',{headers:{'x-telegram-init-data':initData}})
      .then(async response=>{if(!response.ok) throw new Error('Не удалось загрузить каталог услуг.');return response.json() as Promise<{services?:{id:string;name:string;description:string|null;price_minor:number;duration_minutes:number;is_active:number}[]}>;})
      .then(data=>{if(active&&data.services?.length)setServiceCatalog(data.services.map(s=>({id:s.id,name:s.name,detail:s.description??'',duration:s.duration_minutes+' мин',price:Math.round(s.price_minor/100),tag:'SONLASH',active:!!s.is_active})));})
      .catch(error=>{if(active)setApiMessage(error instanceof Error?error.message:'Ошибка загрузки услуг.');});
    return ()=>{active=false;};
  },[role,initData]);

  useEffect(() => {
    if(!initData)return;
    let active=true;
    const loadReviews=async()=>{
      try{
        const response=await fetch(role==='master'?'/api/admin/reviews':'/api/reviews',{headers:{'x-telegram-init-data':initData}});
        if(response.ok){const data=await response.json() as {reviews?:ApiReview[]};if(active)setReviews(data.reviews??[]);}
      }catch{if(active)setReviewMessage('Не удалось загрузить отзывы.');}
    };
    void loadReviews();
    return ()=>{active=false;};
  },[role,initData]);

  useEffect(() => {
    if(role!=='master'||!initData)return;
    let active=true;
    const to=shiftDate(weekStart,6);
    fetch('/api/admin/appointments?from='+weekStart+'&to='+to,{headers:{'x-telegram-init-data':initData}})
      .then(async response=>{if(!response.ok)throw new Error('Не удалось загрузить календарь мастера.');return response.json() as Promise<{appointments?:ApiAppointment[]}>;})
      .then(data=>{if(active)setCalendarAppointments(data.appointments??[]);})
      .catch(error=>{if(active)setApiMessage(error instanceof Error?error.message:'Ошибка календаря.');});
    return ()=>{active=false;};
  },[role,initData,weekStart]);

  useEffect(() => {
    if (role !== 'master' || !initData) return;
    let active = true;
    fetch('/api/admin/working-hours',{headers:{'x-telegram-init-data':initData}})
      .then(async response => { if(!response.ok) throw new Error('Не удалось загрузить расписание.'); return response.json() as Promise<{workingHours?:{weekday:number;start_time:string;end_time:string;is_working:number}[]}>; })
      .then(data => { if(!active || !data.workingHours?.length) return; setWorkingHours(data.workingHours.map(day=>({weekday:day.weekday,startTime:day.start_time,endTime:day.end_time,isWorking:!!day.is_working}))); })
      .catch(error => { if(active) setApiMessage(error instanceof Error?error.message:'Ошибка загрузки расписания.'); });
    return () => {active=false;};
  },[role,initData]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const sr = await fetch('/api/services');
        if (sr.ok) {
          const payload = await sr.json() as { services?: ApiService[] };
          if (active && payload.services?.length) setServiceCatalog(payload.services.map(s => ({ id:s.id, name:s.name, detail:s.description ?? '', duration: s.duration_minutes + ' мин', price:Math.round(s.price_minor/100), tag:'SONLASH' })));
        }
        if (initData) {
          const auth = await fetch('/api/auth/telegram', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({initData}) });
          if (!auth.ok) throw new Error('Не удалось подтвердить Telegram-профиль. Перезапусти приложение через бота.');
          const authData = await auth.json() as { user?: { role?: Role } };
          if (active && authData.user?.role) setRole(authData.user.role);
          const ar = await fetch('/api/appointments', { headers:{'x-telegram-init-data':initData} });
          if (ar.ok) { const data = await ar.json() as { appointments?:ApiAppointment[] }; if(active) setAppointments(data.appointments ?? []); }
          if(active) setApiReady(true);
        } else if(active) setApiMessage('Предпросмотр: открой Mini App из Telegram, чтобы создавать и просматривать реальные записи.');
      } catch (error) { if(active) setApiMessage(error instanceof Error ? error.message : 'Не удалось подключиться к серверу.'); }
    };
    void load();
    return () => { active = false; };
  }, [initData]);
  const nav = role === 'client' ? navClient : navMaster;
  const go = (next: Page) => { setPage(next); setMobileMenu(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const refreshAppointments = async () => {
    if (!initData) return;
    const response = await fetch('/api/appointments', { headers: { 'x-telegram-init-data': initData } });
    if (response.ok) {
      const data = await response.json() as { appointments?: ApiAppointment[] };
      setAppointments(data.appointments ?? []);
    }
    if(role==='master') {
      const to=shiftDate(weekStart,6);
      const calendarResponse=await fetch('/api/admin/appointments?from='+weekStart+'&to='+to,{headers:{'x-telegram-init-data':initData}});
      if(calendarResponse.ok){const calendarData=await calendarResponse.json() as {appointments?:ApiAppointment[]};setCalendarAppointments(calendarData.appointments??[]);}
    }
  };
  const appointmentAction = async (id: string, action: 'confirm' | 'cancel' | 'complete') => {
    setAppointmentBusy(id); setApiMessage('');
    try {
      const response = await fetch('/api/appointments/' + id + '/' + action, { method:'POST', headers:{'x-telegram-init-data':initData} });
      const result = await response.json() as { error?:string };
      if (!response.ok) throw new Error(result.error ?? 'Не удалось изменить запись.');
      await refreshAppointments();
      setApiMessage(action === 'confirm' ? 'Запись подтверждена.' : action === 'complete' ? 'Процедура отмечена завершённой.' : 'Запись отменена.');
    } catch(error) { setApiMessage(error instanceof Error ? error.message : 'Ошибка изменения записи.'); }
    finally { setAppointmentBusy(null); }
  };
  const submitReview=async()=>{
    if(!initData||!reviewAppointmentId)return;
    setReviewMessage('');
    try{
      const response=await fetch('/api/reviews',{method:'POST',headers:{'content-type':'application/json','x-telegram-init-data':initData},body:JSON.stringify({appointmentId:reviewAppointmentId,rating:reviewRating,comment:reviewComment})});
      const result=await response.json() as {error?:string};
      if(!response.ok)throw new Error(result.error||'Не удалось отправить отзыв.');
      setReviewMessage('Отзыв отправлен на модерацию. Спасибо!');
      setReviewAppointmentId('');setReviewComment('');
    }catch(error){setReviewMessage(error instanceof Error?error.message:'Ошибка отправки отзыва.');}
  };
  const moderateReview=async(id:string,status:'published'|'rejected')=>{
    try{
      const response=await fetch('/api/admin/reviews/'+id+'/moderate',{method:'POST',headers:{'content-type':'application/json','x-telegram-init-data':initData},body:JSON.stringify({status})});
      const result=await response.json() as {error?:string};
      if(!response.ok)throw new Error(result.error||'Не удалось изменить отзыв.');
      setReviews(items=>items.map(item=>item.id===id?{...item,status}:item));
    }catch(error){setReviewMessage(error instanceof Error?error.message:'Ошибка модерации.');}
  };
  const saveServices = async () => {
    if(!initData)return;
    setSavingHours(true);setApiMessage('');
    try {
      const response=await fetch('/api/admin/services',{method:'PUT',headers:{'content-type':'application/json','x-telegram-init-data':initData},body:JSON.stringify({services:serviceCatalog.map(s=>({id:s.id,name:s.name,description:s.detail,priceMinor:Math.round(s.price*100),durationMinutes:parseInt(s.duration,10),isActive:s.active!==false}))})});
      const result=await response.json() as {error?:string};
      if(!response.ok)throw new Error(result.error||'Не удалось сохранить услуги.');
      setApiMessage('Каталог услуг сохранён.');
    }catch(error){setApiMessage(error instanceof Error?error.message:'Ошибка сохранения услуг.');}
    finally{setSavingHours(false);}
  };
  const updateService = (id:string, patch:Partial<ServiceCard>) => setServiceCatalog(items=>items.map(item=>item.id===id?{...item,...patch}:item));
  const saveWorkingHours = async () => {
    if(!initData) {setApiMessage('Открой Mini App из Telegram, чтобы сохранить расписание.');return;}
    setSavingHours(true);setApiMessage('');
    try {
      const response=await fetch('/api/admin/working-hours',{method:'PUT',headers:{'content-type':'application/json','x-telegram-init-data':initData},body:JSON.stringify({days:workingHours})});
      const result=await response.json() as {error?:string};
      if(!response.ok) throw new Error(result.error||'Не удалось сохранить расписание.');
      setApiMessage('Рабочее расписание сохранено. Доступные слоты обновятся автоматически.');
    } catch(error) {setApiMessage(error instanceof Error?error.message:'Ошибка сохранения.');}
    finally {setSavingHours(false);}
  };
  const booking = () => { setBookingDone(false); go('booking'); };
  const pageTitle: Record<Page, string> = {
    home: 'Главная', services: 'Услуги', booking: 'Запись', bookings: 'Записи клиентов', appointments: 'Мои записи', portfolio: 'Портфолио',
    reviews: 'Отзывы', profile: 'Профиль', dashboard: 'Обзор студии', calendar: 'Календарь', clients: 'Клиенты', settings: 'Настройки',
  };
  return <><div className={'app-loader'+(appLoading?' is-visible':'')} aria-hidden={!appLoading}><div className="loader-mark"><span className="loader-eye"><i/><b/></span><strong>SONLASH</strong><small>STUDIO</small></div></div><div className="app-shell">
    <aside className="sidebar">
      <button className="brand-lockup" onClick={() => go(role === 'client' ? 'home' : 'dashboard')}><span className="brand-symbol">S</span><span><b>SONLASH</b><i>Studio</i></span></button>
      <div className="sidebar-caption">{role === 'client' ? 'YOUR BEAUTY SPACE' : 'STUDIO MANAGEMENT'}</div>
      <nav className="side-nav">{nav.map(item => <button key={item.id} className={page === item.id ? 'selected' : ''} onClick={() => go(item.id)}><span>{item.icon}</span>{item.label}{item.id === 'appointments' && activeAppointmentCount > 0 && <small>{activeAppointmentCount}</small>}</button>)}
        {role === 'client' && <><div className="sidebar-caption extra-caption">DISCOVER</div><button onClick={() => go('portfolio')} className={page === 'portfolio' ? 'selected' : ''}><span>♡</span>Работы</button><button onClick={() => go('reviews')} className={page === 'reviews' ? 'selected' : ''}><span>☆</span>Отзывы</button></>}
      </nav>
      <div className="sidebar-bottom"><div className="support-card"><span className="support-spark">✧</span><b>Время для себя</b><p>Небольшой ритуал красоты начинается здесь.</p><button onClick={booking}>Записаться ↗</button></div><div className="side-user"><div className="user-avatar">{(user?.first_name ?? (role === 'master' ? 'S' : 'A')).slice(0,1).toUpperCase()}</div><div><b>{role === 'master' ? 'Владелец студии' : user?.first_name ?? 'Гость'}</b><span>{role === 'master' ? 'Мастер' : 'Клиент'}</span></div></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="mobile-brand"><span className="brand-symbol">S</span><b>SONLASH <i>Studio</i></b></div><div className="crumb">SONLASH STUDIO <span>/</span> {pageTitle[page].toUpperCase()}</div><div className="top-actions"><span className="open-status"><i/> Онлайн-запись открыта</span><button className="icon-button" onClick={() => go('profile')}>♙</button>{role === 'master' && <button className="mode-switch" onClick={() => setPage('home')}>Режим клиента ↗</button>}</div><button className="mobile-menu" onClick={() => setMobileMenu(!mobileMenu)}>☰</button></header>
      {mobileMenu && <div className="mobile-nav">{nav.map(n => <button key={n.id} onClick={() => go(n.id)}>{n.icon}　{n.label}</button>)}<button onClick={() => go('portfolio')}>♡　Работы</button><button onClick={() => go('reviews')}>☆　Отзывы</button></div>}
      <div className="content">
        {page === 'home' && <><section className="welcome-line"><div><Eyebrow>WELCOME TO YOUR BEAUTY SPACE</Eyebrow><h1>Красота — в деталях<span>.</span></h1><p>Место, где твой взгляд становится особенным.</p></div><div className="date-chip">✧　{new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long'}).format(new Date())}</div></section>
          <section className="hero-banner"><div className="hero-copy"><Eyebrow>THE ART OF LASHES</Eyebrow><h2>Твой взгляд.<br/><em>Твоя история.</em></h2><p>Подчеркнём естественную красоту с заботой о каждой детали.</p><button className="button-dark" onClick={booking}>Выбрать время <span>↗</span></button><div className="hero-foot">ПЕРСОНАЛЬНЫЙ ПОДХОД　·　БЕРЕЖНАЯ РАБОТА</div></div><div className="hero-photo"><div className="photo-caption">01 / SIGNATURE LOOK</div></div><div className="hero-seal">S<span>✧</span></div></section>
          <section className="feature-strip"><div><span>✧</span><b>Индивидуальный подбор</b><small>Эффект под твои черты</small></div><div><span>♡</span><b>Бережная техника</b><small>Комфорт на каждом этапе</small></div><div><span>◷</span><b>Твоё время</b><small>Удобная онлайн-запись</small></div></section>
          <section className="section-block"><div className="section-title"><div><Eyebrow>CHOOSE YOUR LOOK</Eyebrow><h2>Услуги студии</h2></div><button className="text-link" onClick={() => go('services')}>Все услуги　↗</button></div><div className="service-grid">{serviceCatalog.slice(0,3).map((s,i)=><button className="service-tile" key={s.id} onClick={()=>{setSelectedService(s.id);booking();}}><span className="tile-no">0{i+1} / {s.tag}</span><span className="tile-art"><img src={servicePhotos[s.id]??servicePhotos.classic} alt={'Пример услуги '+s.name} loading="lazy"/></span><b>{s.name}</b><small>{s.duration}</small><strong>{money(s.price)} <i>↗</i></strong></button>)}</div></section>
          <section className="quote-band"><span>“</span><p>Красивые ресницы — это не про перемены. Это про то, чтобы увидеть себя ещё прекраснее.</p><small>SONLASH STUDIO · CARE WITH LOVE</small></section>
        </>}
        {page === 'services' && <><Heading overline="OUR SERVICES" title="Услуги и цены" note={role==='master'?'Редактируй каталог, стоимость и длительность процедур.':'Подберём эффект, который подчеркнёт именно твой взгляд.'}/>{role==='master'?<div className="service-editor">{serviceCatalog.map((s,i)=><section className="service-edit-card" key={s.id}><div className="service-edit-title"><b>0{i+1} · {s.id}</b><label><input type="checkbox" checked={s.active!==false} onChange={e=>updateService(s.id,{active:e.target.checked})}/> Активна</label></div><label>Название<input value={s.name} onChange={e=>updateService(s.id,{name:e.target.value})}/></label><label>Описание<input value={s.detail} onChange={e=>updateService(s.id,{detail:e.target.value})}/></label><div className="service-edit-fields"><label>Цена, ₽<input type="number" min="0" value={s.price} onChange={e=>updateService(s.id,{price:Number(e.target.value)})}/></label><label>Длительность, мин<input type="number" min="15" max="600" step="15" value={parseInt(s.duration,10)} onChange={e=>updateService(s.id,{duration:Number(e.target.value)+' мин'})}/></label></div></section>)}<button className="button-dark" disabled={savingHours} onClick={()=>void saveServices()}>{savingHours?'Сохраняем…':'Сохранить каталог ↗'}</button>{apiMessage&&<div className="soft-note">{apiMessage}</div>}</div>:<div className="service-list-full">{serviceCatalog.filter(s=>s.active!==false).map((s,i)=><article className="service-row" key={s.id}><div className="service-row-no">0{i+1}</div><img className="service-row-photo" src={servicePhotos[s.id]??servicePhotos.classic} alt={'Пример '+s.name} loading="lazy"/><div className="service-row-main"><span>{s.tag}</span><h3>{s.name}</h3><p>{s.detail}</p></div><div className="service-row-time">◷ {s.duration}</div><div className="service-row-price">{money(s.price)}</div><button className="round-arrow" onClick={()=>{setSelectedService(s.id);booking();}}>↗</button></article>)}</div>}<div className="soft-note">✧　Длительность и стоимость отображаются в онлайн-записи автоматически.</div></>}
        {page === 'booking' && <><Heading overline="BOOK YOUR MOMENT" title="Запись онлайн" note="Всего несколько шагов — и время для себя уже забронировано."/><div className="booking-layout"><div className="booking-main"><div className="step-card"><div className="step-head"><span>01</span><div><b>Выбери услугу</b><small>Что будем создавать сегодня?</small></div></div><div className="booking-services">{serviceCatalog.map(s=><button key={s.id} className={selectedService===s.id?'chosen':''} disabled={!!reschedulingId} onClick={()=>setSelectedService(s.id)}><span className="radio-dot"/><span><b>{s.name}</b><small>{s.duration}</small></span><strong>{money(s.price)}</strong></button>)}</div></div><div className="step-card"><div className="step-head"><span>02</span><div><b>Выбери дату</b><small>Доступные даты отмечены точкой</small></div></div><div className="calendar-mini"><div className="calendar-month"><button type="button" aria-label="Предыдущий месяц" onClick={()=>setCalendarMonth(current=>{const d=new Date(current+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7)+'-01';})}>‹</button><b>{new Date(calendarMonth+'T12:00:00+03:00').toLocaleDateString('ru-RU',{month:'long',year:'numeric',timeZone:'Europe/Moscow'})}</b><button type="button" aria-label="Следующий месяц" onClick={()=>setCalendarMonth(current=>{const d=new Date(current+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);return d.toISOString().slice(0,7)+'-01';})}>›</button></div><div className="calendar-days">{['ПН','ВТ','СР','ЧТ','ПТ','СБ','ВС'].map(d=><small key={d}>{d}</small>)}{calendarDates.map(date=>{const day=availability[date];const inMonth=date.slice(0,7)===calendarMonth.slice(0,7);return <button type="button" key={date} disabled={!day?.slots.length||!inMonth||availabilityLoading} className={selectedDate===date?'day-selected':''} onClick={()=>{setSelectedDate(date);setSelectedTime(day?.slots[0]?.time??'');}}>{Number(date.slice(-2))}{day?.slots.length>0&&<i/>}</button>})}</div>{availabilityLoading&&<small className="summary-hint">Обновляем свободные даты…</small>}</div></div><div className="step-card"><div className="step-head"><span>03</span><div><b>Свободное время</b><small>{new Date(selectedDate+'T12:00:00+03:00').toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Moscow'})}</small></div></div><div className="time-slots">{(availability[selectedDate]?.slots??[]).map(slot=><button type="button" key={slot.startsAt} className={selectedTime===slot.time?'time-selected':''} onClick={()=>setSelectedTime(slot.time)}>{slot.time}</button>)}{!availabilityLoading&&!availability[selectedDate]?.slots.length&&<small className="summary-hint">На эту дату свободного времени нет. Выбери другой день.</small>}</div></div><div className="step-card"><div className="step-head"><span>04</span><div><b>Контактные данные</b><small>Чтобы подтвердить запись</small></div></div><div className="form-grid"><label>Твоё имя<input placeholder="Как к тебе обращаться"/></label><label>Номер телефона *<input type="tel" inputMode="tel" autoComplete="tel" required value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+7 (___) ___-__-__" aria-required="true"/></label><label className="wide">Комментарий<textarea value={comment} onChange={e=>setComment(e.target.value)} placeholder="Пожелания к процедуре или важные детали"/></label></div>{!reschedulingId && <label className="consent"><input type="checkbox" checked={bookingConsent} onChange={e=>setBookingConsent(e.target.checked)} required/> Согласна с условиями записи и обработки персональных данных</label>}</div></div><aside className="booking-summary"><Eyebrow>YOUR APPOINTMENT</Eyebrow><h3>Твоя запись</h3><div className="summary-art">✧</div><span className="summary-label">УСЛУГА</span><b>{currentService.name}</b><span className="summary-label">ДАТА И ВРЕМЯ</span><b>{new Date(selectedDate+'T12:00:00+03:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'Europe/Moscow'})} · {selectedTime || 'время не выбрано'}</b><div className="summary-total"><span>Итого</span><strong>{money(currentService.price)}</strong></div><button className="button-dark full" disabled={savingBooking || !selectedSlot || availabilityLoading || phone.replace(/\D/g,'').length < 7 || (!reschedulingId && !bookingConsent)} onClick={async ()=>{
            if (phone.replace(/\D/g,'').length < 7) { setApiMessage('Укажи действующий номер телефона — без него запись невозможна.'); return; }
            if (!reschedulingId && !bookingConsent) { setApiMessage('Подтверди согласие на обработку данных, чтобы отправить запись.'); return; }
            if (!initData) { setApiMessage('Для реальной записи открой приложение из Telegram.'); return; }
            setSavingBooking(true); setApiMessage(''); setBookingDone(false);
            try {
              if (!selectedSlot) throw new Error('Выбери доступное время.');
              const startsAt = selectedSlot.startsAt;
              const response = await fetch(reschedulingId ? '/api/appointments/' + reschedulingId + '/reschedule' : '/api/appointments', { method:'POST', headers:{'content-type':'application/json','x-telegram-init-data':initData}, body:JSON.stringify(reschedulingId ? {startsAt} : {serviceId:currentService.id,startsAt,phone,comment}) });
              const result = await response.json() as { error?:string };
              if (!response.ok) throw new Error(result.error ?? 'Не удалось создать запись.');
              setBookingDone(true); setApiMessage(reschedulingId ? 'Время записи изменено.' : 'Заявка отправлена и сохранена. Статус: ожидает подтверждения.');
              setBookingConsent(false);
              setReschedulingId(null);
              const refreshed = await fetch('/api/appointments', { headers:{'x-telegram-init-data':initData} });
              if(refreshed.ok) { const data = await refreshed.json() as {appointments?:ApiAppointment[]}; setAppointments(data.appointments ?? []); }
            } catch(error) { setApiMessage(error instanceof Error ? error.message : 'Ошибка при создании записи.'); }
            finally { setSavingBooking(false); }
          }}>{savingBooking ? 'Сохраняем…' : reschedulingId ? 'Сохранить новое время　↗' : 'Подтвердить запись　↗'}</button><small className="summary-hint">Запись будет подтверждена после отправки заявки мастеру.</small>{bookingDone&&<div className="inline-success">✓ {apiMessage}</div>}{apiMessage&&!bookingDone&&<div className="soft-note">{apiMessage}</div>}</aside></div></>}
        {page === 'appointments' && <><Heading overline="YOUR VISITS" title="Мои записи" note="Все твои встречи со студией в одном месте."/>{apiMessage&&<div className="soft-note">{apiMessage}</div>}{appointments.length ? appointments.map(a=>{const d=new Date(a.starts_at);const dateOptions: Intl.DateTimeFormatOptions={timeZone:'Europe/Moscow'};const status=a.status==='confirmed'?'ПОДТВЕРЖДЕНО':a.status==='completed'?'ЗАВЕРШЕНО':a.status==='cancelled'?'ОТМЕНЕНО':a.status==='no_show'?'НЕ ПРИШЛА':'ОЖИДАЕТ ПОДТВЕРЖДЕНИЯ';const active=['pending','confirmed'].includes(a.status);return <div className="appointment-card upcoming" key={a.id}><div className="appointment-date"><b>{d.toLocaleDateString('ru-RU',{...dateOptions,day:'2-digit'})}</b><span>{d.toLocaleDateString('ru-RU',{...dateOptions,month:'short'}).toUpperCase()}</span></div><div className="appointment-details"><span className="status-pill">{status}</span><h3>{a.service_name}</h3><p>{d.toLocaleDateString('ru-RU',{...dateOptions,weekday:'long'})} · {d.toLocaleTimeString('ru-RU',{...dateOptions,hour:'2-digit',minute:'2-digit'})} · {a.duration_minutes_snapshot} мин</p>{role==='master'&&<small>{a.first_name??'Клиент'} {a.phone_snapshot??''}</small>}</div><strong>{money(Math.round(a.price_minor_snapshot/100))}</strong>{active&&<div className="appointment-actions">{role==='master'&&a.status==='pending'&&<button className="outline-button" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'confirm')}>Подтвердить</button>}{role==='master'&&a.status==='confirmed'&&<button className="outline-button" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'complete')}>Завершить</button>}{role==='client'&&<button className="outline-button" onClick={()=>{setReschedulingId(a.id);setSelectedService(serviceCatalog.some(s=>s.id===a.id)?a.id:serviceCatalog.find(s=>s.name===a.service_name)?.id??selectedService);setBookingDone(false);go('booking');}}>Перенести</button>}<button className="text-link" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'cancel')}>Отменить</button></div>}</div>}) : <div className="soft-note">{apiReady?'Пока нет записей. Выбери удобное время — и оно появится здесь.':apiMessage||'Загружаем записи…'}</div>}</>}
        {page === 'portfolio' && <><Heading overline="OUR WORKS" title="Портфолио" note="Каждая работа — маленькая история о красоте и деталях."/><div className="portfolio-filters"><button className="filter-active">Все работы</button><button>Классика</button><button>Объёмы</button><button>Эффекты</button></div><div className="portfolio-grid">{['Натуральная классика','Мягкий 2D','Выразительный 3D','Мокрый эффект','Лёгкий акцент','Идеальный изгиб'].map((t,i)=><article className={'portfolio-item portfolio-'+i} key={t}><div className="portfolio-image"><span>SONLASH / 0{i+1}</span></div><b>{t}</b><small>{['CLASSIC','2D VOLUME','3D VOLUME','WET LOOK','NATURAL','LASH DESIGN'][i]}</small></article>)}</div></>}
        {page === 'reviews' && <><Heading overline="KIND WORDS" title={role==='master'?'Модерация отзывов':'Отзывы клиентов'} note={role==='master'?'Публикуй отзывы после проверки.':'Впечатления клиентов о работе студии.'}/>{role==='master'?<div className="review-grid">{reviews.map(review=><article className="review-card" key={review.id}><div className="stars">{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</div><p>{review.comment||'Без комментария'}</p><div className="review-author"><span>{(review.first_name||'К')[0]}</span><b>{review.first_name||'Клиент'}</b><small>{review.service_name} · {review.status}</small></div>{review.status==='pending'&&<div className="appointment-actions"><button className="outline-button" onClick={()=>void moderateReview(review.id,'published')}>Опубликовать</button><button className="text-link" onClick={()=>void moderateReview(review.id,'rejected')}>Отклонить</button></div>}</article>)}</div>:<><div className="review-grid">{reviews.map(review=><article className="review-card" key={review.id}><div className="stars">{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</div><p>“{review.comment||'Без комментария'}”</p><div className="review-author"><span>{(review.first_name||'К')[0]}</span><b>{review.first_name||'Клиент'}</b><small>{review.service_name}</small></div></article>)}</div><section className="panel review-form"><Eyebrow>SHARE YOUR EXPERIENCE</Eyebrow><h2>Оставить отзыв</h2><label>Завершённая процедура<select value={reviewAppointmentId} onChange={e=>setReviewAppointmentId(e.target.value)}><option value="">Выбери запись</option>{appointments.filter(item=>item.status==='completed').map(item=><option key={item.id} value={item.id}>{item.service_name} · {new Date(item.starts_at).toLocaleDateString('ru-RU')}</option>)}</select></label><label>Оценка<select value={reviewRating} onChange={e=>setReviewRating(Number(e.target.value))}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} из 5</option>)}</select></label><label>Комментарий<textarea value={reviewComment} onChange={e=>setReviewComment(e.target.value)} maxLength={1000} placeholder="Расскажи о своих впечатлениях…"/></label><button className="button-dark" disabled={!reviewAppointmentId} onClick={()=>void submitReview()}>Отправить отзыв ↗</button></section></>}{reviewMessage&&<div className="soft-note">{reviewMessage}</div>}</>}
        {page === 'profile' && <><Heading overline="YOUR ACCOUNT" title="Личный кабинет" note="Твои данные и история посещений."/><div className="profile-layout"><div className="profile-card"><div className="profile-avatar">{(user?.first_name??'A').slice(0,1)}</div><h2>{user?.first_name??'Добро пожаловать'}</h2><p>{user?.username?'@'+user.username:'Твой beauty-профиль'}</p><button className="outline-button">Редактировать профиль</button></div><div className="profile-options"><button><span>♧</span><div><b>Личные данные</b><small>Имя, телефон и контакты</small></div><i>↗</i></button><button onClick={()=>go('appointments')}><span>▤</span><div><b>История записей</b><small>Предстоящие и прошлые визиты</small></div><i>↗</i></button><button onClick={()=>go('reviews')}><span>☆</span><div><b>Мои отзывы</b><small>Твои впечатления о студии</small></div><i>↗</i></button><button><span>♡</span><div><b>Уведомления</b><small>Напоминания о записи</small></div><i>↗</i></button></div></div></>}
        {page === 'bookings' && role === 'master' && <><Heading overline="CLIENT BOOKINGS" title="Записи клиентов" note="Все заявки, контакты и статусы в одной панели."/><div className="booking-admin-toolbar"><span>{appointments.length} записей в базе</span><button className="text-link" onClick={()=>void refreshAppointments()}>Обновить список ↻</button></div><div className="admin-booking-list">{appointments.length ? appointments.map(a=><article className="admin-booking-card" key={a.id}><div className="admin-booking-time"><b>{safeDateLabel(a.starts_at,{day:'2-digit',month:'short'})}</b><strong>{safeDateLabel(a.starts_at,{hour:'2-digit',minute:'2-digit'})}</strong></div><div className="admin-booking-info"><h3>{a.first_name||'Клиент'}{a.username?' · @'+a.username:''}</h3><b>{a.service_name}</b><span>{a.phone_snapshot||'Телефон не указан'}</span>{a.comment&&<p>{a.comment}</p>}<small>{a.status==='pending'?'Ожидает подтверждения':a.status==='confirmed'?'Подтверждена':a.status==='completed'?'Завершена':a.status==='cancelled'?'Отменена':'Не состоялась'} · {money(a.price_minor_snapshot/100)}</small></div><div className="schedule-actions">{a.status==='pending'&&<button className="outline-button" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'confirm')}>Подтвердить</button>}{a.status==='confirmed'&&<button className="outline-button" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'complete')}>Завершить</button>}{['pending','confirmed'].includes(a.status)&&<button className="text-link" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'cancel')}>Отменить</button>}</div></article>) : <div className="soft-note">Записей пока нет.</div>}</div></>}
        {page === 'dashboard' && <><Heading overline="STUDIO OVERVIEW" title="Доброе утро, мастер" note="Вот что происходит в SONLASH сегодня."/><div className="stats-grid"><div className="stat-card"><span>ЗАПИСИ СЕГОДНЯ</span><strong>{todayAppointments}</strong><small>Ожидают или подтверждены</small></div><div className="stat-card"><span>ВЫРУЧКА ЗА МЕСЯЦ</span><strong>{money(monthRevenue)}</strong><small>Только завершённые процедуры</small></div><div className="stat-card"><span>КЛИЕНТЫ</span><strong>{clientRows.length}</strong><small>По последним 100 записям</small></div><div className="stat-card"><span>ОТЗЫВЫ</span><strong>—</strong><small>Подключим после модерации</small></div></div><div className="dashboard-columns"><section className="panel"><div className="section-title"><div><Eyebrow>LIVE BOOKINGS</Eyebrow><h2>Заявки клиентов</h2></div><button className="text-link" onClick={()=>void refreshAppointments()}>Обновить ↻</button></div>{appointments.filter(a=>['pending','confirmed'].includes(a.status)).length ? appointments.filter(a=>['pending','confirmed'].includes(a.status)).map(a=><div className="schedule-row" key={a.id}><b>{new Date(a.starts_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</b><div><strong>{a.first_name??'Клиент'}</strong><small>{a.service_name}</small></div><div className="schedule-actions">{a.status==='pending'?<button className="outline-button" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'confirm')}>Подтвердить</button>:<><span className="schedule-done">Подтверждено</span><button className="text-link" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'complete')}>Завершить</button></>}<button className="text-link" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'cancel')}>Отменить</button></div></div>) : <div className="soft-note">Новых заявок пока нет.</div>}</section><section className="panel earnings"><Eyebrow>MONTHLY REVENUE</Eyebrow><h2>Выручка</h2><strong>48 500 ₽</strong><div className="bar-chart">{[35,52,43,70,56,85,62,74,92,68,80,100].map((h,i)=><i key={i} style={{height:h+'%'}}/>)}</div><div className="chart-months"><span>ЯНВ</span><span>ИЮН</span><span>ДЕК</span></div></section></div></>}
        {page === 'calendar' && <><Heading overline="YOUR SCHEDULE" title="Календарь записей" note="Живое расписание из заявок клиентов."/><div className="calendar-toolbar"><button onClick={()=>setCalendarFocus(shiftDate(calendarFocus,-7))}>‹</button><b>{new Date(weekStart+'T12:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long'})} — {new Date(shiftDate(weekStart,6)+'T12:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})}</b><button onClick={()=>setCalendarFocus(shiftDate(calendarFocus,7))}>›</button><div><button className="filter-active" onClick={()=>setCalendarFocus(moscowDateKey())}>Сегодня</button><button onClick={()=>void refreshAppointments()}>Обновить ↻</button></div></div><div className="week-grid">{weekDates.map(date=>{const dayItems=calendarAppointments.filter(item=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(item.starts_at))===date).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));return <div className={date===moscowDateKey()?'week-day today':'week-day'} key={date}><b>{new Date(date+'T12:00:00Z').toLocaleDateString('ru-RU',{weekday:'short',day:'numeric'})}</b><span>{dayItems.length?dayItems.length+' записей':'Свободно'}</span>{dayItems.map(item=><div className="calendar-event" key={item.id}><strong>{new Date(item.starts_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})}</strong> {item.first_name||'Клиент'} · {item.service_name}<small>{item.status==='confirmed'?'Подтверждено':item.status==='pending'?'Ожидает':item.status==='cancelled'?'Отменено':item.status}</small></div>)}</div>})}</div>{!calendarAppointments.length&&<div className="soft-note">На этой неделе записей нет.</div>}</>}
        {page === 'clients' && <><Heading overline="CLIENT DATABASE" title="Клиенты" note="Список формируется по реальным заявкам и истории визитов."/><div className="table-card"><div className="table-head"><span>КЛИЕНТ</span><span>ПОСЛЕДНЯЯ ЗАПИСЬ</span><span>ЗАПИСИ</span><span>ТЕЛЕФОН</span></div>{clientRows.map(client=><div className="table-row" key={client.phone+client.name}><b><span className="client-dot">{client.name[0]}</span>{client.name}</b><span>{new Date(client.last).toLocaleDateString('ru-RU',{day:'2-digit',month:'short',year:'numeric'})}</span><span>{client.count}</span><span>{client.phone}</span></div>)}</div>{!clientRows.length&&<div className="soft-note">Клиенты появятся после первых записей.</div>}</>}
        {page === 'settings' && <><Heading overline="STUDIO SETTINGS" title="Настройки студии" note="Рабочее пространство и параметры записи."/><div className="settings-list"><section><Eyebrow>PROFILE</Eyebrow><h3>Информация о студии</h3><label>Название студии<input defaultValue="SONLASH Studio"/></label><label>Контактный телефон<input placeholder="+7 (___) ___-__-__"/></label><label>Адрес<input placeholder="Укажи адрес студии"/></label></section><section><Eyebrow>WORKING HOURS</Eyebrow><h3>Рабочее расписание</h3>{['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'].map((d,i)=>{const day=workingHours.find(x=>x.weekday===(i+1)%7)!;return <div className="hours-row" key={d}><b>{d}</b><input aria-label={d+' начало'} type="time" value={day.startTime} onChange={e=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,startTime:e.target.value}:x))} disabled={!day.isWorking}/><input aria-label={d+' окончание'} type="time" value={day.endTime} onChange={e=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,endTime:e.target.value}:x))} disabled={!day.isWorking}/><label className="hours-toggle"><input type="checkbox" checked={day.isWorking} onChange={e=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,isWorking:e.target.checked}:x))}/>{day.isWorking?'Рабочий':'Выходной'}</label></div>})}</section><section><Eyebrow>BOOKING RULES</Eyebrow><h3>Параметры записи</h3><label>Минимум времени до записи<select defaultValue="3"><option value="1">1 час</option><option value="3">3 часа</option><option value="24">24 часа</option></select></label><label>Напоминание клиенту<select defaultValue="24"><option value="3">За 3 часа</option><option value="24">За 24 часа</option><option value="48">За 48 часов</option></select></label></section></div><button className="button-dark save-settings" disabled={savingHours} onClick={()=>void saveWorkingHours()}>{savingHours?'Сохраняем…':'Сохранить расписание　↗'}</button>{apiMessage&&<div className="soft-note">{apiMessage}</div>}</>}
      </div>
      <footer className="footer"><span>© 2026 SONLASH STUDIO</span><span>MADE WITH CARE <i>✧</i></span></footer>
    </main>
    <nav className="mobile-tabbar">{nav.map(n=><button key={n.id} className={page===n.id?'active':''} onClick={()=>go(n.id)}><span>{n.icon}</span>{n.label}</button>)}</nav>
  </div></>;
}
export default App;
