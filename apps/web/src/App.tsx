import { useEffect, useMemo, useRef, useState } from 'react';

type Page = 'home' | 'services' | 'booking' | 'confirmation' | 'statistics' | 'appointments' | 'portfolio' | 'reviews' | 'profile' | 'dashboard' | 'calendar' | 'clients' | 'settings' | 'notifications';
type Role = 'client' | 'master';

type ServiceCard = { id: string; name: string; detail: string; duration: string; price: number; tag: string; active?: boolean };
const services: ServiceCard[] = [
  { id: 'classic', name: 'Классическое наращивание', detail: 'Идеальный естественный взгляд', duration: '1 ч 30 мин', price: 3000, tag: 'CLASSIC' },
  { id: '2d', name: '2D объём', detail: 'Выразительный объём', duration: '2 ч', price: 3500, tag: '2D VOLUME' },
  { id: '3d', name: '3D объём', detail: 'Максимальный объём', duration: '2 ч 30 мин', price: 4000, tag: '3D VOLUME' },
  { id: 'wet', name: 'Мокрый эффект', detail: 'Текстурные выразительные лучики', duration: '2 ч', price: 3800, tag: 'WET LOOK' },
  { id: 'remove', name: 'Снятие ресниц', detail: 'Бережное снятие без повреждений', duration: '30 мин', price: 1000, tag: 'CARE' },
];
const navClient: { id: Page; label: string; icon: string }[] = [
  { id: 'home', label: 'Главная', icon: '⌂' }, { id: 'services', label: 'Услуги', icon: '✧' },
  { id: 'booking', label: 'Запись', icon: '＋' }, { id: 'appointments', label: 'Мои записи', icon: '▤' },
  { id: 'profile', label: 'Профиль', icon: '○' },
];
const navMaster: { id: Page; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Обзор', icon: '⌂' }, { id: 'calendar', label: 'Календарь', icon: '▦' },
  { id: 'clients', label: 'Клиенты', icon: '♧' }, { id: 'services', label: 'Услуги', icon: '✧' }, { id: 'reviews', label: 'Отзывы', icon: '☆' },
  { id: 'settings', label: 'Ещё', icon: '•••' },
];
type ApiService = { id: string; name: string; description: string | null; price_minor: number; currency: string; duration_minutes: number };
type ApiAppointment = { id: string; starts_at: string; status: string; price_minor_snapshot: number; duration_minutes_snapshot: number; service_name: string; first_name?: string | null; phone_snapshot?: string | null; comment?: string | null };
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
  const [serviceCatalog, setServiceCatalog] = useState(services);
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [reviews, setReviews] = useState<ApiReview[]>([]);
  const [reviewAppointmentId, setReviewAppointmentId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [calendarAppointments, setCalendarAppointments] = useState<ApiAppointment[]>([]);
  const [apiReady, setApiReady] = useState(false);
  const [apiMessage, setApiMessage] = useState('');
  const [savingBooking, setSavingBooking] = useState(false);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [appointmentBusy, setAppointmentBusy] = useState<string | null>(null);
  const [calendarFocus, setCalendarFocus] = useState(moscowDateKey());
  const [workingHours, setWorkingHours] = useState<WorkingDay[]>(Array.from({length:7},(_,weekday)=>({weekday,startTime:'10:00',endTime:'19:00',isWorking:weekday!==0})));
  const [savingHours, setSavingHours] = useState(false);
  const [phone, setPhone] = useState('');
  const [comment, setComment] = useState('');
  const [role, setRole] = useState<Role>('client');
  const [isMasterAccount, setIsMasterAccount] = useState(false);
  const [selectedService, setSelectedService] = useState('2d');
  const [selectedDate, setSelectedDate] = useState(moscowDateKey());
  const [calendarMonth, setCalendarMonth] = useState(moscowDateKey().slice(0,7) + '-01');
  const [availability, setAvailability] = useState<Record<string, AvailabilityDay>>({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [selectedTime, setSelectedTime] = useState('');
  const [bookingDone, setBookingDone] = useState(false);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [serviceFilter,setServiceFilter]=useState('Все');
  const [serviceSearch,setServiceSearch]=useState(false);
  const [serviceQuery,setServiceQuery]=useState('');
  const [statsPeriod,setStatsPeriod]=useState<'Неделя'|'Месяц'|'Год'>('Неделя');
  const [notificationsEnabled,setNotificationsEnabled]=useState(true);
  const [musicOn, setMusicOn] = useState(false);
  const ambientAudio = useRef<AudioContext | null>(null);
  const musicTimer = useRef<number | null>(null);
  const musicStep = useRef(0);
  useEffect(() => {
    const tg=window.Telegram?.WebApp as any;
    if(!tg)return;
    tg.ready(); tg.expand();
    try{tg.setHeaderColor('#FDF6F5');tg.setBackgroundColor('#FDF6F5');}catch{}
    const sync=()=>document.documentElement.style.setProperty('--tg-viewport-height',(tg.viewportHeight||window.innerHeight)+'px');
    sync(); tg.onEvent('viewportChanged',sync);
    return ()=>{try{tg.offEvent('viewportChanged',sync);}catch{}}
  }, []);
  useEffect(() => () => { if (musicTimer.current !== null) window.clearInterval(musicTimer.current); void ambientAudio.current?.close(); }, []);
  const toggleAmbientMusic = async () => {
    if (ambientAudio.current) {
      if (musicTimer.current !== null) window.clearInterval(musicTimer.current);
      musicTimer.current = null;
      await ambientAudio.current.close();
      ambientAudio.current = null;
      setMusicOn(false);
      return;
    }
    try {
      const context = new window.AudioContext();
      await context.resume();
      const master = context.createGain();
      master.gain.value = 0.22;
      master.connect(context.destination);
      const melody = [293.66, 369.99, 440, 554.37, 440, 369.99, 329.63, 440, 493.88, 440, 369.99, 293.66, 329.63, 369.99, 440, 369.99];
      const playNote = () => {
        const frequency = melody[musicStep.current % melody.length];
        musicStep.current += 1;
        const now = context.currentTime;
        const oscillator = context.createOscillator();
        const envelope = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(frequency, now);
        envelope.gain.setValueAtTime(0.0001, now);
        envelope.gain.exponentialRampToValueAtTime(0.11, now + 0.08);
        envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
        oscillator.connect(envelope);
        envelope.connect(master);
        oscillator.start(now);
        oscillator.stop(now + 1.2);
      };
      playNote();
      musicTimer.current = window.setInterval(playNote, 850);
      ambientAudio.current = context;
      setMusicOn(true);
    } catch { setMusicOn(false); }
  };
  const user = useMemo(() => {
    try {
      const raw = window.Telegram?.WebApp.initData;
      const parsed = raw ? new URLSearchParams(raw).get('user') : null;
      return (window.Telegram?.WebApp as any)?.initDataUnsafe?.user ?? (parsed ? JSON.parse(parsed) as { first_name?: string; username?: string; photo_url?: string } : null);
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
          if (active && authData.user?.role) { setRole(authData.user.role); setIsMasterAccount(authData.user.role === 'master'); }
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
  const switchMode = () => { const nextRole: Role = role === 'master' ? 'client' : 'master'; setRole(nextRole); setPage(nextRole === 'master' ? 'dashboard' : 'home'); setMobileMenu(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };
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
    home: 'Главная', services: 'Услуги', booking: 'Запись', confirmation:'Запись подтверждена', statistics:'Статистика', appointments: 'Мои записи', portfolio: 'Портфолио',
    reviews: 'Отзывы', profile: 'Профиль', dashboard: 'Обзор студии', calendar: 'Календарь', clients: 'Клиенты', settings: 'Настройки', notifications: 'Уведомления',
  };
  return <div className={`app-shell ${role === "master" ? "master-mode" : "client-mode"} ${page === "dashboard" ? "dashboard-mode" : ""}`}>
    {showSplash && <section className="welcome-screen"><div className="welcome-art"><div className="art-eye"><i/><b/></div><span className="art-drape"/></div><div className="welcome-brand"><span className="welcome-monogram">S</span><strong>SONLASH <i>Studio</i></strong><small>Красота в деталях ♡</small></div><button className="welcome-start" onClick={()=>setShowSplash(false)}>Начать <span>→</span></button></section>}
    <aside className="sidebar">
      <button className="brand-lockup" onClick={() => go(role === 'client' ? 'home' : 'dashboard')}><span className="brand-symbol">S</span><span><b>SONLASH</b><i>Studio</i></span></button>
      <div className="sidebar-caption">{role === 'client' ? 'YOUR BEAUTY SPACE' : 'STUDIO MANAGEMENT'}</div>
      <nav className="side-nav">{nav.map(item => <button key={item.id} className={page === item.id ? 'selected' : ''} onClick={() => go(item.id)}><span>{item.icon}</span>{item.label}{item.id === 'appointments' && <small>2</small>}</button>)}
        {role === 'client' && <><div className="sidebar-caption extra-caption">DISCOVER</div><button onClick={() => go('portfolio')} className={page === 'portfolio' ? 'selected' : ''}><span>♡</span>Работы</button><button onClick={() => go('reviews')} className={page === 'reviews' ? 'selected' : ''}><span>☆</span>Отзывы</button></>}
      </nav>
      <div className="sidebar-bottom"><div className="support-card"><span className="support-spark">✧</span><b>Время для себя</b><p>Небольшой ритуал красоты начинается здесь.</p><button onClick={booking}>Записаться ↗</button></div><div className="side-user"><div className="user-avatar">{(user?.first_name ?? (role === 'master' ? 'S' : 'A')).slice(0,1).toUpperCase()}</div><div><b>{role === 'master' ? 'Владелец студии' : user?.first_name ?? 'Гость'}</b><span>{role === 'master' ? 'Мастер' : 'Клиент'}</span></div></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar">{page==='home'?<div className="mobile-brand"><b>SONLASH <i>Studio</i></b></div>:<><button className="header-back" onClick={()=>go(role==='master'?'dashboard':'home')}>←</button><div className="mobile-page-title">{pageTitle[page]}</div><button className="header-action" onClick={()=>page==='services'?setServiceSearch(v=>!v):go('notifications')}>{page==='services'?'⌕':'♧'}</button></>}<div className="crumb">SONLASH STUDIO <span>/</span> {pageTitle[page].toUpperCase()}</div><div className="top-actions"><span className="open-status"><i/> Онлайн-запись открыта</span></div></header>
      {mobileMenu && <div className="mobile-nav">{nav.map(n => <button key={n.id} onClick={() => go(n.id)}>{n.icon}　{n.label}</button>)}{role === 'client' && <><button onClick={() => go('portfolio')}>♡　Работы</button><button onClick={() => go('reviews')}>☆　Отзывы</button></>}{isMasterAccount && <button className="mobile-mode-switch" onClick={switchMode}>{role === 'master' ? '♡　Клиентская страница' : '♛　Панель мастера'}</button>}</div>}
      <div className="content page-transition" key={page}>
        {page === 'home' && <>{/* SONLASH home */}<div className="home-greeting"><div><span className="micro-label">SONLASH STUDIO</span><h1>Привет, {user?.first_name||'Анастасия'}! <span>👋</span></h1><p>Рады видеть тебя в нашей студии ♡</p></div><button className="bell-button" onClick={()=>go('notifications')}>♧</button></div><div className="studio-hero"><div className="studio-placeholder"><div className="studio-neon">S</div><span>STUDIO BEAUTY SPACE</span><i className="flower flower-one">✿</i><i className="flower flower-two">✿</i></div><button className="primary-cta" onClick={booking}>▦　Записаться онлайн <b>→</b></button></div><div className="quick-actions"><button onClick={()=>go('services')}><span>✧</span>Услуги</button><button onClick={()=>go('portfolio')}><span>♡</span>Портфолио</button><button onClick={()=>go('reviews')}><span>☆</span>Отзывы</button><button onClick={()=>go('profile')}><span>○</span>Профиль</button></div><section className="home-services"><div className="section-title"><h2>Наши услуги</h2><button className="text-link" onClick={()=>go('services')}>Все →</button></div><div className="home-service-grid">{serviceCatalog.filter(x=>x.active!==false).slice(0,2).map((x,i)=><button className="home-service-card" key={x.id} onClick={()=>{setSelectedService(x.id);booking();}}><div className={'lash-placeholder lash-'+i}><span>SONLASH</span></div><b>{i===0?'Классическое наращивание':x.name.includes('2D')||x.name.includes('3D')?'2D / 3D эффект':x.name}</b><small>от {money(i===0?3000:x.price)}</small></button>)}</div></section></>}{page === 'services' && <><Heading overline="OUR SERVICES" title="Услуги" note={role==='master'?'Редактируй каталог, стоимость и длительность процедур.':'Подбери эффект, который подчеркнёт именно твой взгляд.'}/>{role==='client'&&<>{serviceSearch&&<input className="service-search" placeholder="Найти услугу" value={serviceQuery} onChange={e=>setServiceQuery(e.target.value)}/>}<div className="service-filters">{['Все','Наращивание','Коррекция'].map(x=><button key={x} className={serviceFilter===x?'selected':''} onClick={()=>setServiceFilter(x)}>{x}</button>)}</div></>}{role==='master'?<div className="service-editor">{serviceCatalog.map((s,i)=><section className="service-edit-card" key={s.id}><div className="service-edit-title"><b>0{i+1} · {s.id}</b><label><input type="checkbox" checked={s.active!==false} onChange={e=>updateService(s.id,{active:e.target.checked})}/> Активна</label></div><label>Название<input value={s.name} onChange={e=>updateService(s.id,{name:e.target.value})}/></label><label>Описание<input value={s.detail} onChange={e=>updateService(s.id,{detail:e.target.value})}/></label><div className="service-edit-fields"><label>Цена, ₽<input type="number" min="0" value={s.price} onChange={e=>updateService(s.id,{price:Number(e.target.value)})}/></label><label>Длительность, мин<input type="number" min="15" max="600" step="15" value={parseInt(s.duration,10)} onChange={e=>updateService(s.id,{duration:Number(e.target.value)+' мин'})}/></label></div></section>)}<button className="button-dark" disabled={savingHours} onClick={()=>void saveServices()}>{savingHours?'Сохраняем…':'Сохранить каталог ↗'}</button>{apiMessage&&<div className="soft-note">{apiMessage}</div>}</div>:<div className="service-list-full">{serviceCatalog.filter(s=>s.active!==false && (serviceQuery===''||s.name.toLowerCase().includes(serviceQuery.toLowerCase())) && (serviceFilter==='Все'||(serviceFilter==='Коррекция'?/коррекц/i.test(s.name):!/коррекц/i.test(s.name)))).map((s,i)=><article className="service-row" key={s.id}><div className={`service-row-photo approved-photo approved-photo-${(i%5)+2}`}/><div className="service-row-no">0{i+1}</div><div className="service-row-main"><span>{s.tag}</span><h3>{s.name}</h3><p>{s.detail}</p></div><div className="service-row-time">◷ {s.duration}</div><div className="service-row-price">{money(s.price)}</div><button className="round-arrow" onClick={()=>{setSelectedService(s.id);booking();}}>↗</button></article>)}</div>}<div className="soft-note">✧　Длительность и стоимость отображаются в онлайн-записи автоматически.</div></>}
        {page === 'confirmation' && <section className="confirmation-screen"><div className="confirmation-flower">✿</div><div className="confirm-check">✓</div><h1>Запись подтверждена!</h1><p>Мы ждём вас {new Date(selectedDate+'T12:00:00+03:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'Europe/Moscow'})} в {selectedTime} ♡</p><button className="primary-cta" onClick={()=>go('appointments')}>Мои записи</button><button className="secondary-cta" onClick={()=>go('home')}>На главную</button></section>}{page === 'booking' && <><Heading overline="BOOK YOUR MOMENT" title="Запись онлайн" note="Всего несколько шагов — и время для себя уже забронировано."/><div className="booking-layout"><div className="booking-main"><div className="step-card"><div className="step-head"><span>01</span><div><b>Выбери услугу</b><small>Что будем создавать сегодня?</small></div></div><div className="booking-services">{serviceCatalog.map((s,i)=><button key={s.id} className={selectedService===s.id?'chosen':''} disabled={!!reschedulingId} onClick={()=>setSelectedService(s.id)}><span className={`booking-service-photo approved-photo approved-photo-${(i%4)+1}`}/><span className="radio-dot"/><span><b>{s.name}</b><small>{s.duration}</small></span><strong>{money(s.price)}</strong></button>)}</div></div><div className="step-card"><div className="step-head"><span>02</span><div><b>Выбери дату</b><small>Доступные даты отмечены точкой</small></div></div><div className="calendar-mini"><div className="calendar-month"><button type="button" aria-label="Предыдущий месяц" onClick={()=>setCalendarMonth(current=>{const d=new Date(current+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7)+'-01';})}>‹</button><b>{new Date(calendarMonth+'T12:00:00+03:00').toLocaleDateString('ru-RU',{month:'long',year:'numeric',timeZone:'Europe/Moscow'})}</b><button type="button" aria-label="Следующий месяц" onClick={()=>setCalendarMonth(current=>{const d=new Date(current+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);return d.toISOString().slice(0,7)+'-01';})}>›</button></div><div className="booking-date-strip">{Array.from({length:5},(_,i)=>shiftDate(selectedDate,i-2)).map(date=>{const day=availability[date];return <button type="button" key={date} disabled={!day?.slots.length||availabilityLoading} className={selectedDate===date?"day-selected":""} onClick={()=>{setSelectedDate(date);setSelectedTime(day?.slots[0]?.time??"");}}><small>{new Date(date+"T12:00:00Z").toLocaleDateString("ru-RU",{weekday:"short"})}</small><b>{Number(date.slice(-2))}</b></button>})}</div>{availabilityLoading&&<small className="summary-hint">Обновляем свободные даты…</small>}</div></div><div className="step-card"><div className="step-head"><span>03</span><div><b>Свободное время</b><small>{new Date(selectedDate+'T12:00:00+03:00').toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Moscow'})}</small></div></div><div className="time-slots">{(availability[selectedDate]?.slots??[]).map(slot=><button type="button" key={slot.startsAt} className={selectedTime===slot.time?'time-selected':''} onClick={()=>setSelectedTime(slot.time)}>{slot.time}</button>)}{!availabilityLoading&&!availability[selectedDate]?.slots.length&&<small className="summary-hint">На эту дату свободного времени нет. Выбери другой день.</small>}</div></div><div className="step-card"><div className="step-head"><span>04</span><div><b>Контактные данные</b><small>Чтобы подтвердить запись</small></div></div><div className="form-grid"><label>Твоё имя<input placeholder="Как к тебе обращаться"/></label><label>Номер телефона<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+7 (___) ___-__-__"/></label><label className="wide">Комментарий<textarea value={comment} onChange={e=>setComment(e.target.value)} placeholder="Пожелания к процедуре или важные детали"/></label></div><label className="consent"><input type="checkbox"/> Согласна с условиями записи и обработки персональных данных</label></div></div><aside className="booking-summary"><Eyebrow>YOUR APPOINTMENT</Eyebrow><h3>Твоя запись</h3><div className="summary-art">✧</div><span className="summary-label">УСЛУГА</span><b>{currentService.name}</b><span className="summary-label">ДАТА И ВРЕМЯ</span><b>{new Date(selectedDate+'T12:00:00+03:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'Europe/Moscow'})} · {selectedTime || 'время не выбрано'}</b><div className="summary-total"><span>Итого</span><strong>{money(currentService.price)}</strong></div><button className="button-dark full" disabled={savingBooking || !selectedSlot || availabilityLoading} onClick={async ()=>{
            if (!initData) { if(!selectedSlot) return; setAppointments(items=>[{id:'preview-'+Date.now(),starts_at:selectedSlot.startsAt,status:'pending',price_minor_snapshot:currentService.price*100,duration_minutes_snapshot:parseInt(currentService.duration,10)||90,service_name:currentService.name,first_name:user?.first_name||'Анастасия',phone_snapshot:phone,comment},...items]); setBookingDone(true); setApiMessage('Демо-запись сохранена в текущем сеансе. Для постоянного сохранения открой приложение через Telegram.'); go('confirmation'); return; }
            setSavingBooking(true); setApiMessage(''); setBookingDone(false);
            try {
              if (!selectedSlot) throw new Error('Выбери доступное время.');
              const startsAt = selectedSlot.startsAt;
              const response = await fetch(reschedulingId ? '/api/appointments/' + reschedulingId + '/reschedule' : '/api/appointments', { method:'POST', headers:{'content-type':'application/json','x-telegram-init-data':initData}, body:JSON.stringify(reschedulingId ? {startsAt} : {serviceId:currentService.id,startsAt,phone,comment}) });
              const result = await response.json() as { error?:string };
              if (!response.ok) throw new Error(result.error ?? 'Не удалось создать запись.');
              setBookingDone(true); setApiMessage(reschedulingId ? 'Время записи изменено.' : 'Заявка отправлена и сохранена. Статус: ожидает подтверждения.'); go('confirmation');
              setReschedulingId(null);
              const refreshed = await fetch('/api/appointments', { headers:{'x-telegram-init-data':initData} });
              if(refreshed.ok) { const data = await refreshed.json() as {appointments?:ApiAppointment[]}; setAppointments(data.appointments ?? []); }
            } catch(error) { setApiMessage(error instanceof Error ? error.message : 'Ошибка при создании записи.'); }
            finally { setSavingBooking(false); }
          }}>{savingBooking ? 'Сохраняем…' : reschedulingId ? 'Сохранить новое время　↗' : 'Подтвердить запись　↗'}</button><small className="summary-hint">Запись будет подтверждена после отправки заявки мастеру.</small>{bookingDone&&<div className="inline-success">✓ {apiMessage}</div>}{apiMessage&&!bookingDone&&<div className="soft-note">{apiMessage}</div>}</aside></div></>}
        {page === 'appointments' && <><Heading overline="YOUR VISITS" title="Мои записи" note="Все твои встречи со студией в одном месте."/>{apiMessage&&<div className="soft-note">{apiMessage}</div>}{appointments.length ? appointments.map(a=>{const d=new Date(a.starts_at);const status=a.status==='confirmed'?'ПОДТВЕРЖДЕНО':a.status==='completed'?'ЗАВЕРШЕНО':a.status==='cancelled'?'ОТМЕНЕНО':a.status==='no_show'?'НЕ ПРИШЛА':'ОЖИДАЕТ ПОДТВЕРЖДЕНИЯ';const active=['pending','confirmed'].includes(a.status);return <div className="appointment-card upcoming" key={a.id}><div className="appointment-date"><b>{d.toLocaleDateString('ru-RU',{day:'2-digit'})}</b><span>{d.toLocaleDateString('ru-RU',{month:'short'}).toUpperCase()}</span></div><div className="appointment-details"><span className="status-pill">{status}</span><h3>{a.service_name}</h3><p>{d.toLocaleDateString('ru-RU',{weekday:'long'})} · {d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})} · {a.duration_minutes_snapshot} мин</p>{role==='master'&&<small>{a.first_name??'Клиент'} {a.phone_snapshot??''}</small>}</div><strong>{money(Math.round(a.price_minor_snapshot/100))}</strong>{active&&<div className="appointment-actions">{role==='master'&&a.status==='pending'&&<button className="outline-button" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'confirm')}>Подтвердить</button>}{role==='master'&&a.status==='confirmed'&&<button className="outline-button" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'complete')}>Завершить</button>}{role==='client'&&<button className="outline-button" onClick={()=>{setReschedulingId(a.id);setSelectedService(serviceCatalog.some(s=>s.id===a.id)?a.id:serviceCatalog.find(s=>s.name===a.service_name)?.id??selectedService);setBookingDone(false);go('booking');}}>Перенести</button>}<button className="text-link" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'cancel')}>Отменить</button></div>}</div>}) : <div className="soft-note">{apiReady?'Пока нет записей. Выбери удобное время — и оно появится здесь.':apiMessage||'Загружаем записи…'}</div>}</>}
        {page === 'portfolio' && <><Heading overline="OUR WORKS" title="Портфолио" note="Каждая работа — маленькая история о красоте и деталях."/><div className="portfolio-filters"><button className="filter-active">Все работы</button><button>Классика</button><button>Объёмы</button><button>Эффекты</button></div><div className="portfolio-grid">{['Натуральная классика','Мягкий 2D','Выразительный 3D','Мокрый эффект','Лёгкий акцент','Идеальный изгиб'].map((t,i)=><article className={'portfolio-item portfolio-'+i} key={t}><div className={`portfolio-image approved-photo approved-photo-${(i%5)+2}`}><span>SONLASH / 0{i+1}</span></div><b>{t}</b><small>{['CLASSIC','2D VOLUME','3D VOLUME','WET LOOK','NATURAL','LASH DESIGN'][i]}</small></article>)}</div></>}
        {page === 'reviews' && <><Heading overline="KIND WORDS" title={role==='master'?'Модерация отзывов':'Отзывы клиентов'} note={role==='master'?'Публикуй отзывы после проверки.':'Впечатления клиентов о работе студии.'}/>{role==='master'?<div className="review-grid">{reviews.map(review=><article className="review-card" key={review.id}><div className="stars">{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</div><p>{review.comment||'Без комментария'}</p><div className="review-author"><span>{(review.first_name||'К')[0]}</span><b>{review.first_name||'Клиент'}</b><small>{review.service_name} · {review.status}</small></div>{review.status==='pending'&&<div className="appointment-actions"><button className="outline-button" onClick={()=>void moderateReview(review.id,'published')}>Опубликовать</button><button className="text-link" onClick={()=>void moderateReview(review.id,'rejected')}>Отклонить</button></div>}</article>)}</div>:<><div className="review-grid">{reviews.map(review=><article className="review-card" key={review.id}><div className="stars">{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)}</div><p>“{review.comment||'Без комментария'}”</p><div className="review-author"><span>{(review.first_name||'К')[0]}</span><b>{review.first_name||'Клиент'}</b><small>{review.service_name}</small></div></article>)}</div><section className="panel review-form"><Eyebrow>SHARE YOUR EXPERIENCE</Eyebrow><h2>Оставить отзыв</h2><label>Завершённая процедура<select value={reviewAppointmentId} onChange={e=>setReviewAppointmentId(e.target.value)}><option value="">Выбери запись</option>{appointments.filter(item=>item.status==='completed').map(item=><option key={item.id} value={item.id}>{item.service_name} · {new Date(item.starts_at).toLocaleDateString('ru-RU')}</option>)}</select></label><label>Оценка<select value={reviewRating} onChange={e=>setReviewRating(Number(e.target.value))}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} из 5</option>)}</select></label><label>Комментарий<textarea value={reviewComment} onChange={e=>setReviewComment(e.target.value)} maxLength={1000} placeholder="Расскажи о своих впечатлениях…"/></label><button className="button-dark" disabled={!reviewAppointmentId} onClick={()=>void submitReview()}>Отправить отзыв ↗</button></section></>}{reviewMessage&&<div className="soft-note">{reviewMessage}</div>}</>}
        {page === 'notifications' && <><Heading overline="YOUR UPDATES" title="Уведомления" note="Важные новости и напоминания студии."/><div className="notifications-list"><article><span className="notification-icon">▣</span><div><b>Напоминание о записи</b><p>Завтра, 14:00</p><small>2 мин назад</small></div></article><article><span className="notification-icon">♔</span><div><b>Скидка 10%</b><p>На следующее посещение</p><small>1 час назад</small></div></article><article><span className="notification-icon">♥</span><div><b>Спасибо!</b><p>За доверие и выбор SONLASH Studio ♡</p><small>2 дня назад</small></div></article></div></>}
        {page === 'profile' && <><div className="profile-hero"><div className="profile-avatar-large" style={user?.photo_url?{backgroundImage:"url("+user.photo_url+")",backgroundSize:"cover",backgroundPosition:"center",color:"transparent"}:undefined}>{(user?.first_name||'А').slice(0,1)}</div><button className="camera-badge">⌕</button><h1>{user?.first_name||'Анастасия'}</h1><span>Мастер</span></div><div className="profile-menu"><button onClick={()=>go('appointments')}><span>▤</span>Мои записи <b>›</b></button><button><span>🎁</span>Бонусная программа <b>›</b></button><button onClick={()=>setNotificationsEnabled(v=>!v)}><span>♧</span>Уведомления <i className={notificationsEnabled?'toggle-on':'toggle-off'} /></button><button><span>ⓘ</span>О приложении <b>›</b></button><button><span>♡</span>Поддержка <b>›</b></button><button onClick={()=>{setRole('client');go('home');}}> <span>↪</span>Выйти <b>›</b></button></div></>}{page === 'dashboard' && <><div className="master-head"><div className="master-avatar">{(user?.first_name||'А').slice(0,1)}</div><div><b>{user?.first_name||'Анастасия'}</b><small>Мастер　⌄</small></div><button onClick={switchMode}>↪</button></div><div className="master-metrics"><div><small>Сегодня</small><b>{todayAppointments||5}</b><span>записей</span></div><div><small>Клиентов</small><b>{clientRows.length||12}</b><span>всего</span></div><div><small>Выручка</small><b>{money(monthRevenue||24000)}</b><span>сегодня</span></div></div><section className="master-schedule"><div className="section-title"><h2>Расписание на сегодня</h2><button className="text-link" onClick={()=>go('calendar')}>Все →</button></div></section><div className="dashboard-columns"><section className="panel"><div className="section-title"><div><Eyebrow>LIVE BOOKINGS</Eyebrow><h2>Заявки клиентов</h2></div><button className="text-link" onClick={()=>void refreshAppointments()}>Обновить ↻</button></div>{appointments.filter(a=>['pending','confirmed'].includes(a.status)).length ? appointments.filter(a=>['pending','confirmed'].includes(a.status)).map(a=><div className="schedule-row" key={a.id}><b>{new Date(a.starts_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})}</b><div><strong>{a.first_name??'Клиент'}</strong><small>{a.service_name}</small></div><div className="schedule-actions">{a.status==='pending'?<button className="outline-button" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'confirm')}>Подтвердить</button>:<><span className="schedule-done">Подтверждено</span><button className="text-link" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'complete')}>Завершить</button></>}<button className="text-link" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'cancel')}>Отменить</button></div></div>) : <div className="soft-note">Новых заявок пока нет.</div>}</section><button className="master-stat-link" onClick={()=>go('statistics')}>Открыть статистику →</button><section className="panel earnings"><Eyebrow>MONTHLY REVENUE</Eyebrow><h2>Выручка</h2><strong>{money(monthRevenue)}</strong><svg className="revenue-line-chart" viewBox="0 0 320 110" role="img" aria-label="График выручки за неделю"><path d="M8 92 L52 75 L96 64 L140 40 L184 56 L228 29 L272 18 L312 8"/><path className="chart-fill" d="M8 92 L52 75 L96 64 L140 40 L184 56 L228 29 L272 18 L312 8 L312 110 L8 110 Z"/><g><circle cx="8" cy="92" r="3"/><circle cx="52" cy="75" r="3"/><circle cx="96" cy="64" r="3"/><circle cx="140" cy="40" r="3"/><circle cx="184" cy="56" r="3"/><circle cx="228" cy="29" r="3"/><circle cx="272" cy="18" r="3"/><circle cx="312" cy="8" r="3"/></g></svg><div className="chart-months"><span>ЯНВ</span><span>ИЮН</span><span>ДЕК</span></div></section></div></>}
        {page === 'statistics' && <><div className="period-switch">{(['Неделя','Месяц','Год'] as const).map(x=><button className={statsPeriod===x?'selected':''} key={x} onClick={()=>setStatsPeriod(x)}>{x}</button>)}</div><section className="revenue-card"><span>ВЫРУЧКА · {statsPeriod.toUpperCase()}</span><strong>{money(statsPeriod==='Неделя'?124500:statsPeriod==='Месяц'?monthRevenue:monthRevenue*12||124500)}</strong><small>↑ +12%</small><svg viewBox="0 0 320 120" preserveAspectRatio="none" aria-label="График выручки"><path d="M5 98 C35 80 38 84 58 68 S92 78 112 58 S145 62 165 44 S200 59 220 34 S260 40 280 18 S300 18 315 8"/><g><circle cx="5" cy="98" r="3"/><circle cx="58" cy="68" r="3"/><circle cx="112" cy="58" r="3"/><circle cx="165" cy="44" r="3"/><circle cx="220" cy="34" r="3"/><circle cx="280" cy="18" r="3"/><circle cx="315" cy="8" r="3"/></g></svg><div className="chart-labels"><span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Вс</span></div></section><div className="stats-mini-grid"><div><span>Клиенты</span><b>47</b><small>↑ +8%</small></div><div><span>Отзывы</span><b>4.9</b><small>↑ +0.1</small></div></div></>}{page === 'calendar' && <><Heading overline="YOUR SCHEDULE" title="Календарь записей" note="Живое расписание из заявок клиентов."/><div className="calendar-toolbar"><button onClick={()=>setCalendarFocus(shiftDate(calendarFocus,-7))}>‹</button><b>{new Date(weekStart+'T12:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long'})} — {new Date(shiftDate(weekStart,6)+'T12:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})}</b><button onClick={()=>setCalendarFocus(shiftDate(calendarFocus,7))}>›</button><div><button className="filter-active" onClick={()=>setCalendarFocus(moscowDateKey())}>Сегодня</button><button onClick={()=>void refreshAppointments()}>Обновить ↻</button></div></div><div className="week-grid">{weekDates.map(date=>{const dayItems=calendarAppointments.filter(item=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(item.starts_at))===date).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));return <div className={date===moscowDateKey()?'week-day today':'week-day'} key={date}><b>{new Date(date+'T12:00:00Z').toLocaleDateString('ru-RU',{weekday:'short',day:'numeric'})}</b><span>{dayItems.length?dayItems.length+' записей':'Свободно'}</span>{dayItems.map(item=><div className="calendar-event" key={item.id}><strong>{new Date(item.starts_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})}</strong> {item.first_name||'Клиент'} · {item.service_name}<small>{item.status==='confirmed'?'Подтверждено':item.status==='pending'?'Ожидает':item.status==='cancelled'?'Отменено':item.status}</small></div>)}</div>})}</div>{!calendarAppointments.length&&<div className="soft-note">На этой неделе записей нет.</div>}</>}
        {page === 'clients' && <><Heading overline="CLIENT DATABASE" title="Клиенты" note="Список формируется по реальным заявкам и истории визитов."/><div className="table-card"><div className="table-head"><span>КЛИЕНТ</span><span>ПОСЛЕДНЯЯ ЗАПИСЬ</span><span>ЗАПИСИ</span><span>ТЕЛЕФОН</span></div>{clientRows.map(client=><div className="table-row" key={client.phone+client.name}><b><span className="client-dot">{client.name[0]}</span>{client.name}</b><span>{new Date(client.last).toLocaleDateString('ru-RU',{day:'2-digit',month:'short',year:'numeric'})}</span><span>{client.count}</span><span>{client.phone}</span></div>)}</div>{!clientRows.length&&<div className="soft-note">Клиенты появятся после первых записей.</div>}</>}
        {page === 'settings' && <><Heading overline="STUDIO SETTINGS" title="Настройки студии" note="Рабочее пространство и параметры записи."/><div className="settings-list"><section><Eyebrow>PROFILE</Eyebrow><h3>Информация о студии</h3><label>Название студии<input defaultValue="SONLASH Studio"/></label><label>Контактный телефон<input placeholder="+7 (___) ___-__-__"/></label><label>Адрес<input placeholder="Укажи адрес студии"/></label></section><section><Eyebrow>WORKING HOURS</Eyebrow><h3>Рабочее расписание</h3>{['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'].map((d,i)=>{const day=workingHours.find(x=>x.weekday===(i+1)%7)!;return <div className="hours-row" key={d}><b>{d}</b><input aria-label={d+' начало'} type="time" value={day.startTime} onChange={e=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,startTime:e.target.value}:x))} disabled={!day.isWorking}/><input aria-label={d+' окончание'} type="time" value={day.endTime} onChange={e=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,endTime:e.target.value}:x))} disabled={!day.isWorking}/><label className="hours-toggle"><input type="checkbox" checked={day.isWorking} onChange={e=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,isWorking:e.target.checked}:x))}/>{day.isWorking?'Рабочий':'Выходной'}</label></div>})}</section><section><Eyebrow>BOOKING RULES</Eyebrow><h3>Параметры записи</h3><label>Минимум времени до записи<select defaultValue="3"><option value="1">1 час</option><option value="3">3 часа</option><option value="24">24 часа</option></select></label><label>Напоминание клиенту<select defaultValue="24"><option value="3">За 3 часа</option><option value="24">За 24 часа</option><option value="48">За 48 часов</option></select></label></section></div><button className="button-dark save-settings" disabled={savingHours} onClick={()=>void saveWorkingHours()}>{savingHours?'Сохраняем…':'Сохранить расписание　↗'}</button>{apiMessage&&<div className="soft-note">{apiMessage}</div>}</>}
      </div>
      <footer className="footer"><span>© 2026 SONLASH STUDIO</span><span>MADE WITH CARE <i>✧</i></span></footer>
    </main>
    <button className={`ambient-toggle ${musicOn ? 'is-playing' : ''}`} onClick={() => void toggleAmbientMusic()} aria-label={musicOn ? 'Выключить фоновую музыку' : 'Включить фоновую музыку'} title={musicOn ? 'Выключить музыку' : 'Включить спокойную музыку'}><span>{musicOn ? '♫' : '♪'}</span><small>{musicOn ? 'Звук включён' : 'Тихая музыка'}</small></button>
    <nav className="mobile-tabbar">{(role==='client' ? [{id:'home' as Page,label:'Главная',icon:'⌂'},{id:'booking' as Page,label:'Запись',icon:'▦'},{id:'statistics' as Page,label:'Статистика',icon:'▥'},{id:'profile' as Page,label:'Профиль',icon:'○'}] : [{id:'dashboard' as Page,label:'Расписание',icon:'▦'},{id:'clients' as Page,label:'Клиенты',icon:'♧'},{id:'statistics' as Page,label:'Статистика',icon:'▥'},{id:'settings' as Page,label:'Настройки',icon:'⚙'}]).map(n=><button key={n.id} className={page===n.id?'active':''} onClick={()=>go(n.id)}><span>{n.icon}</span>{n.label}</button>)}{isMasterAccount&&<button className="mode-tab" onClick={switchMode}><span>{role==='master'?'♡':'♛'}</span>{role==='master'?'Клиент':'Мастер'}</button>}</nav>
  </div>;
}
export default App;
