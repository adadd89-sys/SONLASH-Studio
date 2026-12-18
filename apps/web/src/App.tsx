import { usePhotos, PhotoManager, Portfolio } from './Photos';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

type Page = 'home' | 'services' | 'booking' | 'confirmation' | 'statistics' | 'appointments' | 'portfolio' | 'photos' | 'reviews' | 'profile' | 'dashboard' | 'calendar' | 'clients' | 'settings' | 'notifications';
type Role = 'client' | 'master';

type ServiceCard = { id: string; name: string; detail: string; duration: string; price: number; tag: string; active?: boolean };
const services: ServiceCard[] = [
  { id: 'classic', name: 'Классическое наращивание', detail: 'Идеальный естественный взгляд', duration: '1 ч 30 мин', price: 3000, tag: 'CLASSIC' },
  { id: '2d', name: '2D / 3D эффект', detail: 'Выразительный объём', duration: '2 ч', price: 3500, tag: '2D VOLUME' },
  { id: 'lami', name: 'Ламинирование ресниц', detail: 'Изгиб и уход за натуральными ресницами', duration: '1 ч', price: 3000, tag: 'LAMI' },
  { id: 'correction', name: 'Коррекция ресниц', detail: 'Обновление через 2–3 недели', duration: '1 ч 30 мин', price: 2000, tag: 'CARE' },
];
type ApiService = { id: string; name: string; description: string | null; price_minor: number; currency: string; duration_minutes: number };
type ApiAppointment = { id: string; starts_at: string; status: string; price_minor_snapshot: number; duration_minutes_snapshot: number; service_name: string; first_name?: string | null; phone_snapshot?: string | null; comment?: string | null };
type AvailabilitySlot = { time: string; startsAt: string };
type AvailabilityDay = { date: string; available: boolean; slots: AvailabilitySlot[] };
type WorkingDay = { weekday:number; startTime:string; endTime:string; isWorking:boolean };
type ApiReview = {id:string;rating:number;comment:string|null;status?:string;first_name:string|null;service_name:string;created_at:number};
type StatsPeriod = 'Неделя'|'Месяц'|'Год';

/* ---------- photos (cut from the approved design mockup) ---------- */
const IMG = {
  gift: '/design/gift.jpg',
  flowers: '/design/flowers.jpg',
  flowersCorner: '/design/flowers-right.jpg',
};

/* ---------- dates ---------- */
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
function moscowTime(value: unknown): string {
  const date = parseApiDate(value);
  return date ? new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'}).format(date) : '—';
}
function shiftDate(date: string, days: number): string {
  const value = new Date(date + 'T12:00:00Z');
  if (!Number.isFinite(value.getTime())) return moscowDateKey();
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0,10);
}
function mondayOf(date: string): string {
  return shiftDate(date, -((new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7));
}
function mondayGridStart(month: string): string { return mondayOf(month.slice(0,7) + '-01'); }
const WEEKDAYS = ['Вс','Пн','Вт','Ср','Чт','Пт','Сб'];
const MONTHS_SHORT = ['Я','Ф','М','А','М','И','И','А','С','О','Н','Д'];
const weekdayShort = (date: string) => WEEKDAYS[new Date(date + 'T12:00:00Z').getUTCDay()];
const dayMonth = (date: string) => new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(date + 'T12:00:00Z'));
const money = (n: number) => new Intl.NumberFormat('ru-RU').format(Math.round(n)) + ' ₽';
const plural = (n: number, one: string, few: string, many: string) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many; };
const statusLabel = (status: string) => status === 'confirmed' ? 'Подтверждена' : status === 'completed' ? 'Пришла' : status === 'cancelled' ? 'Отменена' : status === 'no_show' ? 'Не пришла' : 'Ожидает';

/* ---------- icons ---------- */
const ICONS = {
  home: <path d="M3.5 10.2 12 3.5l8.5 6.7V20a1 1 0 0 1-1 1H15v-6.2H9V21H4.5a1 1 0 0 1-1-1z"/>,
  calendar: <><rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M8 2.5v4M16 2.5v4M3 9.5h18"/><path className="icon-accent" d="m8.5 16 1.8-1.7 1.8 1.6 3.4-3"/></>,
  chart: <><rect x="3.5" y="12" width="4.2" height="8.5" rx="1.2"/><rect x="9.9" y="4" width="4.2" height="16.5" rx="1.2"/><rect x="16.3" y="8.5" width="4.2" height="12" rx="1.2"/></>,
  settings: <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></>,
  scissors: <><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></>,
  star: <path d="m12 2.8 2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z"/>,
  user: <><circle cx="12" cy="8" r="4.2"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
  users: <><circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path className="icon-accent" d="M15.5 3.6a4 4 0 0 1 0 8.2M22 21a7 7 0 0 0-3.8-6.2"/></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></>,
  back: <path d="M20 12H4m7 7-7-7 7-7"/>,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6"/>,
  search: <><circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.3-4.3"/></>,
  chevron: <path d="m9 18 6-6-6-6"/>,
  chevronDown: <path d="m6 9 6 6 6-6"/>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path className="icon-accent" d="m16 17 5-5-5-5M21 12H9"/></>,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/></>,
  info: <><circle cx="12" cy="12" r="9.5"/><path d="M12 16v-4.5M12 8h.01"/></>,
  help: <><circle cx="12" cy="12" r="9.5"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/></>,
  wallet: <><path d="M9 3.5h6l-1.6 3.2h-2.8z"/><path d="M10.6 6.7C6.4 8.6 4 12.4 4 15.6 4 19.3 7.2 21 12 21s8-1.7 8-5.4c0-3.2-2.4-7-6.6-8.9"/><path className="icon-accent" d="M10.6 17.5v-6h2.1a1.6 1.6 0 0 1 0 3.2h-2.1m-1 1.4h3.4"/></>,
  camera: <><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3.2"/></>,
  check: <path d="M20 6 9 17l-5-5"/>,
  heart: <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>,
  crown: <path d="m2.5 8 4.8 4L12 5l4.7 7 4.8-4-2 11h-15z"/>,
  refresh: <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8m0-5v5h-5"/>,
  clock: <><circle cx="12" cy="12" r="9.5"/><path d="M12 7v5l3 2"/></>,
};
type IconName = keyof typeof ICONS;
function Icon({ name, size = 22, className }: { name: IconName; size?: number; className?: string }) {
  return <svg className={'icon ' + (className ?? '')} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>;
}
function Logo({ className = '' }: { className?: string }) {
  return <div className={'logo ' + className}><span className="logo-word">SONLASH</span><span className="logo-script">Studio</span></div>;
}
function TopBar({ title, onBack, action }: { title: string; onBack: () => void; action?: ReactNode }) {
  return <header className="topbar"><button className="icon-button" onClick={onBack} aria-label="Назад"><Icon name="back" size={24}/></button><h1>{title}</h1><div className="topbar-action">{action}</div></header>;
}

/* ---------- chart ---------- */
function smoothPath(points: [number, number][]): string {
  if (!points.length) return '';
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i], p1 = points[i], p2 = points[i + 1], p3 = points[i + 2] ?? p2;
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}
function RevenueChart({ values, labels }: { values: number[]; labels: string[] }) {
  const w = 300, h = 120, top = 10, bottom = 112, left = 8, right = 292;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i): [number, number] => [left + (values.length > 1 ? i * (right - left) / (values.length - 1) : 0), bottom - (v / max) * (bottom - top - 8) - 4]);
  const line = smoothPath(pts);
  const area = line + ` L${right} ${h} L${left} ${h} Z`;
  return <div className="chart">
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-label="График выручки">
      <defs><linearGradient id="revenueFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#E88C96" stopOpacity=".42"/><stop offset="1" stopColor="#F7D9DB" stopOpacity="0"/></linearGradient></defs>
      <path d={area} fill="url(#revenueFill)"/>
      <path d={line} fill="none" stroke="#E07F8A" strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
    </svg>
    <div className="chart-dots">{pts.map((p, i) => <i key={i} style={{ left: (p[0] / w * 100) + '%', top: (p[1] / h * 100) + '%' }}/>)}</div>
    <div className="chart-labels">{labels.map((l, i) => <span key={i}>{l}</span>)}</div>
  </div>;
}
function Sparkles() {
  const star = (x: number, y: number, s: number, key: number) => <path key={key} d={`M${x} ${y - s}C${x + s * .15} ${y - s * .15} ${x + s * .15} ${y - s * .15} ${x + s} ${y}C${x + s * .15} ${y + s * .15} ${x + s * .15} ${y + s * .15} ${x} ${y + s}C${x - s * .15} ${y + s * .15} ${x - s * .15} ${y + s * .15} ${x - s} ${y}C${x - s * .15} ${y - s * .15} ${x - s * .15} ${y - s * .15} ${x} ${y - s}Z`}/>;
  return <svg className="sparkles" viewBox="0 0 240 160" aria-hidden="true"><g fill="#F0B3B9">{[[38,34,13],[198,52,14],[22,88,6],[212,104,7],[56,128,6],[190,140,8],[78,12,4],[170,18,4]].map(([x,y,s],i)=>star(x,y,s,i))}</g></svg>;
}

type AdminOverview = { date:string; pending:number; moderation:number; revenue:number; items:ApiAppointment[] };
const shortcuts: [Page,IconName,string][] = [
  ['calendar','calendar','Календарь'],['appointments','clock','Все записи'],['reviews','star','Отзывы'],
  ['services','scissors','Услуги и цены'],['photos','image','Фото'],['settings','settings','Часы работы']
];

function AdminPanel({initData, name, avatar, open, preview, act, busy, notice}:{
  initData:string; name:string; avatar:string; open:(page:Page)=>void; preview:()=>void;
  act:(id:string,action:'confirm'|'cancel'|'complete')=>Promise<void>; busy:string|null; notice:string;
}) {
  const [data,setData] = useState<AdminOverview>();
  const [revision,setRevision] = useState(0);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState(false);
  const [queue,setQueue] = useState(true);
  const [expanded,setExpanded] = useState('');
  const [cancel,setCancel] = useState('');
  const reload = () => setRevision(n=>n+1);
  useEffect(()=>{
    const controller = new AbortController();
    setLoading(true);
    fetch('/api/admin/overview',{headers:{'x-telegram-init-data':initData},signal:controller.signal})
      .then(async r=>{
        if(!r.ok) throw new Error();
        const result = await r.json() as AdminOverview;
        if(!controller.signal.aborted) {setData(result);setError(false);}
      })
      .catch(()=>{if(!controller.signal.aborted)setError(true);})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[initData,revision]);
  useEffect(()=>{
    const refresh = ()=>{if(!document.hidden)reload();};
    document.addEventListener('visibilitychange',refresh);
    return ()=>document.removeEventListener('visibilitychange',refresh);
  },[]);
  const today = data?.items.filter(a=>moscowDateKeyFromApi(a.starts_at)===data.date) ?? [];
  const visible = queue ? data?.items.filter(a=>a.status==='pending') ?? [] : today;
  async function change(id:string, action:'confirm'|'complete'|'cancel') {
    await act(id,action);
    setExpanded('');setCancel('');reload();
  }
  return <section className="admin">
    <header className="master-head">
      <div className="avatar">{avatar?<img src={avatar} alt=""/>:name.slice(0,1)}</div>
      <div className="master-name"><small>SONLASH STUDIO</small><h1>Админ-панель</h1></div>
      <button className="icon-button" disabled={loading||!!busy} onClick={reload} aria-label="Обновить сводку"><Icon name="refresh" size={19}/></button>
    </header>
    {error && <button className="note wide" role="alert" onClick={reload}>Не удалось обновить сводку. Повторить</button>}
    <div className="admin-summary" aria-busy={loading}>
      <div><small>Выручка за месяц</small><strong>{data?money(data.revenue/100):'…'}</strong></div>
      <button onClick={()=>setQueue(false)}><small>{data?dayMonth(data.date):'Сегодня'}</small><b>{data?today.length:'…'} {plural(today.length,'визит','визита','визитов')}</b></button>
    </div>
    <div className="admin-links">{shortcuts.map(([id,icon,label])=>
      <button key={id} onClick={()=>open(id)}><Icon name={icon} size={23}/>{label}
        {id==='reviews' && !!data?.moderation && <b aria-label={'На модерации: '+data.moderation}>{data.moderation}</b>}
      </button>)}</div>
    <div className="admin-tabs">
      <button aria-pressed={queue} onClick={()=>setQueue(true)}>Заявки {data?.pending ?? '…'}</button>
      <button aria-pressed={!queue} onClick={()=>setQueue(false)}>Сегодня {data?today.length:'…'}</button>
    </div>
    {notice && <p className="note" role="status">{notice}</p>}
    {data && !error && !visible.length && <div className="admin-empty"><Icon name="calendar" size={28}/>{queue?'Нет заявок на подтверждение':'На сегодня записей нет'}</div>}
    {queue && data && data.pending>visible.length && <p className="page-note">Показаны ближайшие {visible.length} заявок. Список обновится после обработки.</p>}
    {visible.map(a=><article className="admin-entry" key={a.id}>
      <button className="admin-row" aria-expanded={expanded===a.id} onClick={()=>{setExpanded(expanded===a.id?'':a.id);setCancel('');}}>
        <span><b>{moscowTime(a.starts_at)}</b><small>{dayMonth(moscowDateKeyFromApi(a.starts_at))}</small></span>
        <span><b>{a.first_name||'Клиент'}</b><small>{a.service_name}</small>{!queue && <small>{statusLabel(a.status)}</small>}</span>
        <Icon name="chevronDown" size={18}/>
      </button>
      {expanded===a.id && <div className="admin-detail">
        <b>{money(a.price_minor_snapshot/100)} · {a.duration_minutes_snapshot} мин</b>
        {a.phone_snapshot && <span>{a.phone_snapshot}</span>}
        {a.comment && <span>{a.comment}</span>}
        {a.status!=='completed' && (cancel===a.id ? <>
          <strong>Отменить эту запись?</strong>
          <button className="btn btn-rose" disabled={!!busy} onClick={()=>change(a.id,'cancel')}>Да, отменить</button>
          <button className="link" onClick={()=>setCancel('')}>Оставить запись</button>
        </> : <>
          <button className="btn btn-dark" disabled={!!busy||loading||error} onClick={()=>change(a.id,a.status==='pending'?'confirm':'complete')}>
            {busy===a.id?'Сохраняем…':a.status==='pending'?'Подтвердить':'Завершить визит'}
          </button>
          <button className="link danger" disabled={!!busy||loading||error} onClick={()=>setCancel(a.id)}>Отменить запись</button>
        </>)}
      </div>}
    </article>)}
    <button className="link preview-client" onClick={preview}><Icon name="user" size={18}/>Клиентская страница</button>
  </section>;
}

/* Demo data outside Telegram */
const DEMO_SERIES: Record<StatsPeriod, number[]> = {
  'Неделя': [6200, 9800, 15500, 16900, 15800, 28400, 31900],
  'Месяц': [61000, 78500, 92300, 124500],
  'Год': [210000, 240000, 265000, 250000, 290000, 320000, 305000, 340000, 365000, 390000, 410000, 455000],
};
const DEMO_TOTAL: Record<StatsPeriod, number> = { 'Неделя': 124500, 'Месяц': 356300, 'Год': 4040000 };

function App() {
  const [page, setPage] = useState<Page>('home');
  const history = useRef<Page[]>([]);
  const gallery = usePhotos();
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
  const [bookingConfirmed,setBookingConfirmed] = useState(false);
  const [savingBooking, setSavingBooking] = useState(false);
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [appointmentBusy, setAppointmentBusy] = useState<string | null>(null);
  const [calendarFocus, setCalendarFocus] = useState(moscowDateKey());
  const [workingHours, setWorkingHours] = useState<WorkingDay[]>(Array.from({length:7},(_,weekday)=>({weekday,startTime:'10:00',endTime:'19:00',isWorking:weekday!==0})));
  const [savingHours, setSavingHours] = useState(false);
  const [phone, setPhone] = useState('');
  const [comment, setComment] = useState('');
  const phoneField = useRef<HTMLInputElement>(null);
  const [role, setRole] = useState<Role>('client');
  const [isMasterAccount, setIsMasterAccount] = useState(false);
  const [selectedService, setSelectedService] = useState('classic');
  const [selectedDate, setSelectedDate] = useState(moscowDateKey());
  const [calendarMonth, setCalendarMonth] = useState(moscowDateKey().slice(0,7) + '-01');
  const [showMonth, setShowMonth] = useState(false);
  const [availability, setAvailability] = useState<Record<string, AvailabilityDay>>({});
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [selectedTime, setSelectedTime] = useState('');
  const [showSplash, setShowSplash] = useState(true);
  const [serviceFilter,setServiceFilter]=useState('Все');
  const [serviceSearch,setServiceSearch]=useState(false);
  const [serviceQuery,setServiceQuery]=useState('');
  const [statsPeriod,setStatsPeriod]=useState<StatsPeriod>('Неделя');
  const [notificationsEnabled,setNotificationsEnabled]=useState(true);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<number | null>(null);
  const showToast = (text: string) => { setToast(text); if (toastTimer.current !== null) window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setToast(''), 2600); };

  useEffect(() => {
    const tg=window.Telegram?.WebApp as any;
    if(!tg)return;
    tg.ready(); tg.expand();
    try{tg.setHeaderColor('#FBECEB');tg.setBackgroundColor('#FBECEB');}catch{}
    const sync=()=>document.documentElement.style.setProperty('--tg-viewport-height',(tg.viewportHeight||window.innerHeight)+'px');
    sync(); tg.onEvent('viewportChanged',sync);
    return ()=>{try{tg.offEvent('viewportChanged',sync);}catch{}}
  }, []);
  const user = useMemo(() => {
    try {
      const raw = window.Telegram?.WebApp.initData;
      const parsed = raw ? new URLSearchParams(raw).get('user') : null;
      return ((window.Telegram?.WebApp as any)?.initDataUnsafe?.user ?? (parsed ? JSON.parse(parsed) : null)) as { first_name?: string; username?: string; photo_url?: string } | null;
    } catch { return null; }
  }, []);
  const currentService = serviceCatalog.find(s => s.id === selectedService) ?? serviceCatalog[0];
  const initData = window.Telegram?.WebApp.initData ?? '';
  const demo = !initData;
  const firstName = user?.first_name || 'Гость';
  const avatarUrl = user?.photo_url || '';
  const calendarDates = useMemo(() => Array.from({length:42}, (_,i) => shiftDate(mondayGridStart(calendarMonth), i)), [calendarMonth]);
  const selectedSlot = availability[selectedDate]?.slots.find(slot => slot.time === selectedTime);
  const weekStart = mondayOf(calendarFocus);
  const weekDates = Array.from({length:7},(_,i)=>shiftDate(weekStart,i));
  const bookingWeek = Array.from({length:7},(_,i)=>shiftDate(mondayOf(selectedDate),i));
  const clientRows = useMemo(() => { const map = new Map<string,{name:string;phone:string;last:string;count:number}>(); for(const item of appointments){const key=item.phone_snapshot||item.first_name||item.id;const old=map.get(key);const date=item.starts_at;if(old){old.count++;if(date>old.last)old.last=date;}else map.set(key,{name:item.first_name||'Клиент',phone:item.phone_snapshot||'—',last:date,count:1});}return Array.from(map.values()).sort((a,b)=>b.last.localeCompare(a.last));},[appointments]);
  const todayKey=moscowDateKey();
  const monthKey=todayKey.slice(0,7);
  const avgRating = reviews.length ? reviews.reduce((sum,r)=>sum+r.rating,0)/reviews.length : 0;

  /* statistics series */
  const stats = useMemo(() => {
    const completed = appointments.filter(a => a.status === 'completed').map(a => ({ key: moscowDateKeyFromApi(a.starts_at), sum: a.price_minor_snapshot / 100 }));
    const sumBetween = (from: string, to: string) => completed.filter(a => a.key >= from && a.key <= to).reduce((s, a) => s + a.sum, 0);
    const thisWeek = mondayOf(todayKey);
    if (statsPeriod === 'Неделя') {
      const values = Array.from({length:7}, (_, i) => { const d = shiftDate(thisWeek, i); return sumBetween(d, d); });
      return { values, labels: ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'], total: values.reduce((a,b)=>a+b,0), previous: sumBetween(shiftDate(thisWeek,-7), shiftDate(thisWeek,-1)) };
    }
    if (statsPeriod === 'Месяц') {
      const start = monthKey + '-01';
      const values = Array.from({length:5}, (_, i) => sumBetween(shiftDate(start, i*7), i === 4 ? monthKey + '-31' : shiftDate(start, i*7+6)));
      const prevMonth = new Date(start + 'T12:00:00Z'); prevMonth.setUTCMonth(prevMonth.getUTCMonth() - 1);
      const prevKey = prevMonth.toISOString().slice(0,7);
      return { values, labels: ['1 нед','2 нед','3 нед','4 нед','5 нед'], total: values.reduce((a,b)=>a+b,0), previous: sumBetween(prevKey + '-01', prevKey + '-31') };
    }
    const year = todayKey.slice(0,4);
    const values = Array.from({length:12}, (_, m) => { const mk = year + '-' + String(m+1).padStart(2,'0'); return sumBetween(mk + '-01', mk + '-31'); });
    const prevYear = String(Number(year) - 1);
    return { values, labels: MONTHS_SHORT, total: values.reduce((a,b)=>a+b,0), previous: sumBetween(prevYear + '-01-01', prevYear + '-12-31') };
  }, [appointments, statsPeriod, todayKey, monthKey]);
  const statValues = demo ? DEMO_SERIES[statsPeriod] : stats.values;
  const statLabels = demo ? (statsPeriod === 'Неделя' ? ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'] : statsPeriod === 'Месяц' ? ['1 нед','2 нед','3 нед','4 нед'] : MONTHS_SHORT) : stats.labels;
  const statTotal = demo ? DEMO_TOTAL[statsPeriod] : stats.total;
  const statDelta = demo ? 12 : stats.previous > 0 ? Math.round((stats.total - stats.previous) / stats.previous * 100) : null;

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
          const first = (data.days ?? []).find(day => day.date >= todayKey && day.slots.length > 0);
          return first?.date ?? current;
        });
      } catch (error) {
        if (!active) return;
        if (demo) {
          // Preview outside Telegram: show the slot grid from the design.
          const times = ['09:00','09:30','10:00','10:30','11:00','11:30','12:00','12:30','13:00','13:30','14:00','14:30'];
          const days = Array.from({length:42},(_,i)=>shiftDate(mondayGridStart(calendarMonth),i));
          setAvailability(Object.fromEntries(days.map(date=>{const off=date<todayKey||new Date(date+'T12:00:00Z').getUTCDay()===0;return [date,{date,available:!off,slots:off?[]:times.map(time=>({time,startsAt:date+'T'+time+':00+03:00'}))}];})));
        } else setApiMessage(error instanceof Error ? error.message : 'Ошибка загрузки календаря.');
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
        if(!response.ok)throw new Error();
        const data=await response.json() as {reviews?:ApiReview[]};
        if(active)setReviews(data.reviews??[]);
      }catch{if(active)setReviewMessage('Не удалось загрузить отзывы.');}
    };
    void loadReviews();
    return ()=>{active=false;};
  },[role,initData,page==='reviews']);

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
          if (active && payload.services?.length) {
            const list = payload.services.map(s => ({ id:s.id, name:s.name, detail:s.description ?? '', duration: s.duration_minutes + ' мин', price:Math.round(s.price_minor/100), tag:'SONLASH' }));
            setServiceCatalog(list);
            setSelectedService(current => list.some(s => s.id === current) ? current : list[0].id);
          }
        }
        if (initData) {
          const auth = await fetch('/api/auth/telegram', { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({initData}) });
          if (!auth.ok) throw new Error('Не удалось подтвердить Telegram-профиль. Перезапусти приложение через бота.');
          const authData = await auth.json() as { user?: { role?: Role } };
          if (active && authData.user?.role) { setRole(authData.user.role); setIsMasterAccount(authData.user.role === 'master'); if (authData.user.role === 'master') setPage('dashboard'); }
          const ar = await fetch('/api/appointments', { headers:{'x-telegram-init-data':initData} });
          if (ar.ok) { const data = await ar.json() as { appointments?:ApiAppointment[] }; if(active) setAppointments(data.appointments ?? []); }
          if(active) setApiReady(true);
        }
      } catch (error) { if(active && initData) setApiMessage(error instanceof Error ? error.message : 'Не удалось подключиться к серверу.'); }
    };
    void load();
    return () => { active = false; };
  }, [initData]);

  /* navigation */
  const rootPage: Page = role === 'master' ? 'dashboard' : 'home';
  const tabs: { id: Page; label: string; icon: IconName }[] = role === 'client'
    ? [{id:'home',label:'Главная',icon:'home'},{id:'booking',label:'Запись',icon:'calendar'},{id:'statistics',label:'Статистика',icon:'chart'},{id:'profile',label:'Профиль',icon:'user'}]
    : [{id:'dashboard',label:'Панель',icon:'crown'},{id:'clients',label:'Клиенты',icon:'users'},{id:'statistics',label:'Статистика',icon:'chart'},{id:'settings',label:'Настройки',icon:'settings'}];
  const go = (next: Page, reset = false) => {
    if (reset) history.current = [];
    else if (next !== page) history.current.push(page);
    setPage(next); window.scrollTo({ top: 0 });
  };
  const back = () => { const prev = history.current.pop(); setPage(prev ?? rootPage); window.scrollTo({ top: 0 }); };
  const switchMode = () => { const nextRole: Role = role === 'master' ? 'client' : 'master'; setRole(nextRole); history.current = []; setPage(nextRole === 'master' ? 'dashboard' : 'home'); window.scrollTo({ top: 0 }); };
  const backRef = useRef(back); backRef.current = back;
  useEffect(() => {
    const button = (window.Telegram?.WebApp as any)?.BackButton;
    if (!button) return;
    const handler = () => backRef.current();
    if (page === rootPage || showSplash) button.hide(); else button.show();
    button.onClick(handler);
    return () => { try { button.offClick(handler); } catch {} };
  }, [page, rootPage, showSplash]);
  const closeApp = () => { const tg = window.Telegram?.WebApp; if (tg && initData) tg.close(); else { history.current = []; setShowSplash(true); setPage(rootPage); } };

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
  const openBooking = (serviceId?: string) => { if (serviceId) setSelectedService(serviceId); setApiMessage(''); go('booking'); };
  const confirmBooking = async () => {
    if (!selectedSlot) return;
    if (!initData) {
      setAppointments(items=>[{id:'preview-'+Date.now(),starts_at:selectedSlot.startsAt,status:'pending',price_minor_snapshot:currentService.price*100,duration_minutes_snapshot:parseInt(currentService.duration,10)||90,service_name:currentService.name,first_name:firstName,phone_snapshot:phone,comment},...items]);
      go('confirmation'); return;
    }
    if (!reschedulingId && !/^\d{7,15}$/.test(phone.replace(/\D/g,''))) {
      setApiMessage('Укажи номер телефона для связи с мастером, от 7 до 15 цифр.');
      phoneField.current?.focus();
      return;
    }
    setSavingBooking(true); setApiMessage('');
    try {
      const startsAt = selectedSlot.startsAt;
      const response = await fetch(reschedulingId ? '/api/appointments/' + reschedulingId + '/reschedule' : '/api/appointments', { method:'POST', headers:{'content-type':'application/json','x-telegram-init-data':initData}, body:JSON.stringify(reschedulingId ? {startsAt} : {serviceId:currentService.id,startsAt,phone,comment}) });
      const result = await response.json() as { error?:string; status?:string };
      if (!response.ok) throw new Error(result.error ?? 'Не удалось создать запись.');
      setBookingConfirmed(result.status==='confirmed');
      setReschedulingId(null);
      go('confirmation');
      await refreshAppointments();
    } catch(error) { setApiMessage(error instanceof Error ? error.message : 'Ошибка при создании записи.'); }
    finally { setSavingBooking(false); }
  };
  const serviceMatches = (s: ServiceCard) => {
    const name = s.name.toLowerCase();
    if (serviceQuery && !name.includes(serviceQuery.toLowerCase())) return false;
    if (serviceFilter === 'Наращивание') return /классик|наращ|2d|3d|объ|эффект/.test(name);
    if (serviceFilter === 'Коррекция') return /коррекц/.test(name);
    if (serviceFilter === 'Ламинирование') return /ламин/.test(name);
    if (serviceFilter === 'Снятие') return /снят/.test(name);
    return true;
  };
  const photoFor = (id: string) => gallery.src('service:'+id) || '/design/monogram.svg';
  const pickMonth = (delta: number) => setCalendarMonth(current=>{const d=new Date(current+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta);return d.toISOString().slice(0,7)+'-01';});

  const showTabbar = !showSplash && !['booking','confirmation'].includes(page) && !(page === 'services' && role === 'client');
  const activeTab = tabs.some(t => t.id === page) ? page : null;


  return <div className={`app ${role}-mode page-${page} ${showTabbar ? 'with-tabbar' : ''}`}>
    {showSplash && <section className="splash">
      <img className="splash-photo" src={gallery.src('splash') || '/design/monogram.svg'} alt=""/>
      <div className="splash-silk"/>
      <div className="splash-glints" aria-hidden="true"><Sparkles/></div>
      <div className="splash-brand">
        <span className="splash-ornament" aria-hidden="true">✦</span>
        <Logo className="logo-large"/>
        <p>Красота в деталях <span className="heart">♡</span></p>
      </div>
      <button className="btn btn-dark splash-start" onClick={()=>setShowSplash(false)}>Начать <Icon name="arrow" size={19}/></button>
    </section>}

    <main className="screen" inert={showSplash} key={page + role}>
      {/* ---------------- CLIENT HOME ---------------- */}
      {page === 'home' && <>
        <header className="home-header"><Logo/><button className="icon-button" onClick={()=>go('notifications')} aria-label="Уведомления"><Icon name="bell" size={26}/></button></header>
        <section className="studio-hero">
          {gallery.src('studio') ? <img src={gallery.src('studio')} alt="Студия SONLASH"/> : <span aria-hidden="true" className="hero-script">Sonlash</span>}
          <div className="studio-welcome">
            <h2>{user?.first_name ? `Привет, ${firstName}!` : "Добро пожаловать!"}</h2>
            <p>Студия наращивания ресниц</p>
          </div>
        </section>
        <button className="btn btn-dark cta" onClick={()=>openBooking()}><Icon name="calendar" size={21}/>Записаться онлайн<Icon name="arrow" size={18}/></button>
        <nav className="quick-actions">
          {([['services','Услуги','scissors'],['portfolio','Портфолио','image'],['reviews','Отзывы','star'],['profile','Профиль','user']] as [Page,string,IconName][]).map(([id,label,icon])=><button key={id} onClick={()=>go(id)}><span><Icon name={icon} size={25}/></span>{label}</button>)}
        </nav>
        <div className="section-head"><h2>Наши услуги</h2><button className="link" onClick={()=>go('services')}>Все <Icon name="arrow" size={16}/></button></div>
        <div className="home-services">
          {serviceCatalog.filter(x=>x.active!==false).slice(0,2).map(s=><button className="home-service" key={s.id} onClick={()=>openBooking(s.id)}>
            <img src={photoFor(s.id)} alt=""/>
            <span className="home-service-info"><b>{s.name}</b><small>{money(s.price)} <span>· {s.duration}</span></small></span>
          </button>)}
        </div>
      </>}

      {/* ---------------- SERVICES ---------------- */}
      {page === 'services' && role === 'client' && <>
        <TopBar title="Услуги" onBack={back} action={<button className="icon-button" onClick={()=>setServiceSearch(v=>!v)} aria-label="Поиск"><Icon name="search" size={25}/></button>}/>
        {serviceSearch && <input className="search-input" autoFocus placeholder="Найти услугу" value={serviceQuery} onChange={e=>setServiceQuery(e.target.value)}/>}
        <div className="chips">{['Все','Наращивание','Коррекция','Ламинирование','Снятие'].map(x=><button key={x} className={serviceFilter===x?'chip active':'chip'} onClick={()=>setServiceFilter(x)}>{x}</button>)}</div>
        <div className="service-list">
          {serviceCatalog.filter(s=>s.active!==false && serviceMatches(s)).map(s=><button className="service-card" key={s.id} onClick={()=>openBooking(s.id)}>
            <img src={photoFor(s.id)} alt=""/>
            <span className="service-card-info"><b>{s.name}</b>{s.detail && <span className="service-detail">{s.detail}</span>}<small>{money(s.price)} <span>· {s.duration}</span></small></span>
            <Icon name="chevron" size={20} className="chev"/>
          </button>)}
          {!serviceCatalog.some(s=>s.active!==false && serviceMatches(s)) && <div className="note">По этому фильтру пока нет услуг.</div>}
        </div>
        <button className="bonus-card" onClick={()=>showToast('Бонусная программа скоро появится ♡')}>
          <span><b>Бонусная программа</b><small>Копите баллы и получайте скидки ♡</small></span>
          <img src={IMG.gift} alt=""/>
          <Icon name="chevron" size={18} className="chev"/>
        </button>
      </>}
      {page === 'services' && role === 'master' && <>
        <TopBar title="Услуги" onBack={back}/>
        <p className="page-note">Редактируй каталог, стоимость и длительность процедур.</p>
        <div className="stack">{serviceCatalog.map((s,i)=><section className="card form-card" key={s.id}>
          <div className="form-card-head"><b>0{i+1} · {s.id}</b><label className="check"><input type="checkbox" checked={s.active!==false} onChange={e=>updateService(s.id,{active:e.target.checked})}/> Активна</label></div>
          <label>Название<input value={s.name} onChange={e=>updateService(s.id,{name:e.target.value})}/></label>
          <label>Описание<input value={s.detail} onChange={e=>updateService(s.id,{detail:e.target.value})}/></label>
          <div className="two-col"><label>Цена, ₽<input type="number" min="0" value={s.price} onChange={e=>updateService(s.id,{price:Number(e.target.value)})}/></label><label>Минут<input type="number" min="15" max="600" step="15" value={parseInt(s.duration,10)||0} onChange={e=>updateService(s.id,{duration:Number(e.target.value)+' мин'})}/></label></div>
        </section>)}</div>
        <button className="btn btn-dark wide" disabled={savingHours} onClick={()=>void saveServices()}>{savingHours?'Сохраняем…':'Сохранить каталог'}</button>
        {apiMessage&&<div className="note">{apiMessage}</div>}
      </>}

      {/* ---------------- BOOKING ---------------- */}
      {page === 'booking' && <>
        <TopBar title={reschedulingId ? 'Перенос записи' : 'Запись'} onBack={()=>{setReschedulingId(null);back();}} action={<button className={showMonth?'icon-button on':'icon-button'} onClick={()=>setShowMonth(v=>!v)} aria-label="Календарь"><Icon name="calendar" size={26}/></button>}/>
        {showMonth && <section className="month card">
          <div className="month-head"><button className="icon-button" onClick={()=>pickMonth(-1)} aria-label="Предыдущий месяц"><Icon name="back" size={18}/></button><b>{new Intl.DateTimeFormat('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(calendarMonth+'T12:00:00Z'))}</b><button className="icon-button" onClick={()=>pickMonth(1)} aria-label="Следующий месяц"><Icon name="arrow" size={18}/></button></div>
          <div className="month-grid">{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=><small key={d}>{d}</small>)}{calendarDates.map(date=>{const ok=!!availability[date]?.slots.length;return <button key={date} disabled={!ok} className={[date===selectedDate?'active':'',date.slice(0,7)!==calendarMonth.slice(0,7)?'muted':''].join(' ')} onClick={()=>{setSelectedDate(date);setShowMonth(false);}}>{Number(date.slice(-2))}</button>;})}</div>
        </section>}
        <div className="day-strip">{bookingWeek.map(date=>{const ok=!!availability[date]?.slots.length;return <button key={date} disabled={!ok||availabilityLoading} className={date===selectedDate?'day active':'day'} onClick={()=>{if(date.slice(0,7)!==calendarMonth.slice(0,7))setCalendarMonth(date.slice(0,7)+'-01');setSelectedDate(date);}}><small>{weekdayShort(date)}</small><b>{Number(date.slice(-2))}</b></button>;})}</div>
        <div className="week-nav"><button className="link" onClick={()=>{const d=shiftDate(mondayOf(selectedDate),-7);setCalendarMonth(d.slice(0,7)+'-01');setSelectedDate(d);}}>← Пред. неделя</button><button className="link" onClick={()=>{const d=shiftDate(mondayOf(selectedDate),7);setCalendarMonth(d.slice(0,7)+'-01');setSelectedDate(d);}}>След. неделя →</button></div>
        <h2 className="block-title">Время на {dayMonth(selectedDate)}</h2>
        <div className="slots">{(availability[selectedDate]?.slots??[]).map(slot=><button type="button" key={slot.startsAt} className={selectedTime===slot.time?'slot active':'slot'} onClick={()=>setSelectedTime(slot.time)}>{slot.time}</button>)}</div>
        {availabilityLoading && <div className="note">Обновляем свободное время…</div>}
        {!availabilityLoading && !availability[selectedDate]?.slots.length && <div className="note">На {dayMonth(selectedDate)} свободного времени нет. Выбери другой день.</div>}
        <button className="booking-service" disabled={!!reschedulingId} onClick={()=>go('services')}>
          <img src={photoFor(currentService.id)} alt=""/>
          <span><b>{currentService.name}</b><strong>{money(currentService.price)} · {currentService.duration}</strong></span>
        </button>
        {!reschedulingId && <div className="contact card">
          <label>Телефон для связи<input ref={phoneField} required={!demo} type="tel" autoComplete="tel" maxLength={40} value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+7 (___) ___-__-__"/></label>
          <label>Комментарий для мастера<textarea rows={2} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Необязательно"/></label>
        </div>}
        {apiMessage && <div className="note">{apiMessage}</div>}
        <button className="btn btn-rose wide" disabled={savingBooking || !selectedSlot || availabilityLoading} onClick={()=>void confirmBooking()}>{savingBooking ? 'Сохраняем…' : reschedulingId ? 'Сохранить новое время' : 'Подтвердить запись'}</button>
      </>}

      {/* ---------------- CONFIRMATION ---------------- */}
      {page === 'confirmation' && <section className="confirmation">
        <div className="confirm-badge"><Sparkles/><span><Icon name="check" size={58}/></span></div>
        <h1>{demo?'Пример записи':bookingConfirmed?'Запись перенесена':'Заявка отправлена'}</h1>
        <p>{dayMonth(selectedDate)} в {selectedTime}<br/>{demo?'Для записи открой студию в Telegram':bookingConfirmed?'До встречи в студии ♡':'Ожидает подтверждения мастера'}</p>
        <button className="btn btn-dark wide" onClick={()=>go('appointments', true)}>Мои записи</button>
        <button className="btn btn-outline wide" onClick={()=>go(rootPage, true)}>На главную</button>
        <img className="confirm-flowers" src={IMG.flowers} alt=""/>
      </section>}

      {/* ---------------- MASTER DASHBOARD ---------------- */}
      {page === 'dashboard' && role==='master' && isMasterAccount &&
        <AdminPanel initData={initData} name={firstName} avatar={avatarUrl} preview={switchMode}
          act={appointmentAction} busy={appointmentBusy} notice={apiMessage}
          open={id=>{setApiMessage('');if(id==='calendar')setCalendarFocus(moscowDateKey());go(id);}}/>}

      {/* ---------------- STATISTICS ---------------- */}
      {page === 'statistics' && <>
        <TopBar title="Статистика" onBack={back} action={<button className="icon-button" onClick={()=>role==='master'?go('calendar'):go('appointments')} aria-label="Календарь"><Icon name="calendar" size={26}/></button>}/>
        <div className="segmented">{(['Неделя','Месяц','Год'] as const).map(x=><button className={statsPeriod===x?'active':''} key={x} onClick={()=>setStatsPeriod(x)}>{x}</button>)}</div>
        <section className="revenue card">
          <span className="revenue-label">Выручка</span>
          <strong>{money(statTotal)}</strong>
          {statDelta !== null && <small className={statDelta >= 0 ? 'delta up' : 'delta down'}>{statDelta >= 0 ? '↑ +' : '↓ '}{statDelta}%</small>}
          <RevenueChart values={statValues} labels={statLabels}/>
        </section>
        <div className="mini-stats">
          <div className="card mini"><Icon name="users" size={30} className="rose"/><div><span>Клиенты</span><b>{demo&&!clientRows.length?47:clientRows.length}</b>{demo&&<small className="delta up">↑ +8%</small>}</div></div>
          <div className="card mini"><svg className="star-filled" viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path d="m12 2.8 2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z"/></svg><div><span>Отзывы</span><b>{demo&&!reviews.length?'4.9':avgRating?avgRating.toFixed(1):'—'}</b>{demo&&<small className="delta up">↑ +0.1</small>}</div></div>
        </div>
      </>}

      {/* ---------------- PROFILE ---------------- */}
      {page === 'profile' && <>
        <img className="profile-flowers" src={IMG.flowersCorner} alt=""/>
        <section className="profile-hero">
          <div className="avatar avatar-xl">{avatarUrl ? <img src={avatarUrl} alt=""/> : firstName.slice(0,1)}<span className="avatar-badge"><Icon name="camera" size={17}/></span></div>
          <h1>{firstName}</h1>
          <span>{role === 'master' ? 'Мастер' : 'Клиент'}</span>
        </section>
        <div className="menu card">
          <button onClick={()=>go('appointments')}><Icon name="calendar"/><span>Мои записи</span><Icon name="chevron" size={18} className="chev"/></button>
          <button onClick={()=>showToast('Бонусная программа скоро появится ♡')}><Icon name="gift"/><span>Бонусная программа</span><Icon name="chevron" size={18} className="chev"/></button>
          <button onClick={()=>setNotificationsEnabled(v=>!v)} role="switch" aria-checked={notificationsEnabled}><Icon name="bell"/><span>Уведомления</span><i className={notificationsEnabled?'toggle on':'toggle'}/></button>
        </div>
        <div className="menu card">
          <button onClick={()=>showToast('SONLASH Studio · версия 0.1')}><Icon name="info"/><span>О приложении</span><Icon name="chevron" size={18} className="chev"/></button>
          <button onClick={()=>showToast('Напиши мастеру в Telegram — ответим ♡')}><Icon name="help"/><span>Поддержка</span><Icon name="chevron" size={18} className="chev"/></button>
          {isMasterAccount && <button onClick={switchMode}><Icon name="crown"/><span>{role==='master'?'Клиентский режим':'Панель мастера'}</span><Icon name="chevron" size={18} className="chev"/></button>}
          <button onClick={closeApp}><Icon name="logout"/><span>Выйти</span><Icon name="chevron" size={18} className="chev"/></button>
        </div>
      </>}

      {/* ---------------- APPOINTMENTS ---------------- */}
      {page === 'appointments' && <>
        <TopBar title={role==='master'?'Записи':'Мои записи'} onBack={back}/>
        {apiMessage&&<div className="note">{apiMessage}</div>}
        <div className="stack">{appointments.length ? appointments.map(a=>{const active=['pending','confirmed'].includes(a.status);const key=moscowDateKeyFromApi(a.starts_at);return <article className="card appointment" key={a.id}>
          <div className="appointment-top">
            <span className="date-chip"><b>{key?Number(key.slice(-2)):'—'}</b><small>{key?new Intl.DateTimeFormat('ru-RU',{month:'short',timeZone:'UTC'}).format(new Date(key+'T12:00:00Z')).replace('.',''):''}</small></span>
            <span className="appointment-info"><b>{a.service_name}</b><small>{key?weekdayShort(key):''} · {moscowTime(a.starts_at)} · {a.duration_minutes_snapshot} мин</small>{role==='master'&&<small>{a.first_name??'Клиент'} {a.phone_snapshot??''}</small>}</span>
            <span className={'pill pill-' + a.status}>{statusLabel(a.status)}</span>
          </div>
          <div className="appointment-bottom"><strong>{money(Math.round(a.price_minor_snapshot/100))}</strong>{active&&<div className="actions">
            {role==='master'&&a.status==='pending'&&<button className="btn btn-small btn-dark" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'confirm')}>Подтвердить</button>}
            {role==='master'&&a.status==='confirmed'&&<button className="btn btn-small btn-dark" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'complete')}>Завершить</button>}
            {role==='client'&&<button className="btn btn-small btn-outline" onClick={()=>{setReschedulingId(a.id);setSelectedService(serviceCatalog.find(s=>s.name===a.service_name)?.id??selectedService);go('booking');}}>Перенести</button>}
            <button className="link danger" disabled={appointmentBusy===a.id} onClick={()=>void appointmentAction(a.id,'cancel')}>Отменить</button>
          </div>}</div>
        </article>;}) : <div className="empty card">{apiReady||demo?'Пока нет записей. Выбери удобное время — и оно появится здесь.':'Загружаем записи…'}{role==='client'&&<button className="btn btn-dark wide" onClick={()=>openBooking()}>Записаться онлайн</button>}</div>}</div>
      </>}

      {/* ---------------- PORTFOLIO ---------------- */}
      {page === 'portfolio' && <>
        <TopBar title="Портфолио" onBack={back}/>
        <Portfolio gallery={gallery}/>
      </>}

      {/* ---------------- REVIEWS ---------------- */}
      {page === 'reviews' && <>
        <TopBar title={role==='master'?'Модерация отзывов':'Отзывы'} onBack={back}/>
        <div className="stack">{reviews.map(review=><article className="card review" key={review.id}>
          <div className="stars">{'★'.repeat(review.rating)}<span>{'★'.repeat(5-review.rating)}</span></div>
          <p>{review.comment||'Без комментария'}</p>
          <div className="review-author"><span className="avatar avatar-sm">{(review.first_name||'К')[0]}</span><span><b>{review.first_name||'Клиент'}</b><small>{review.service_name}{role==='master'&&review.status?' · '+review.status:''}</small></span></div>
          {role==='master'&&review.status==='pending'&&<div className="actions"><button className="btn btn-small btn-dark" onClick={()=>void moderateReview(review.id,'published')}>Опубликовать</button><button className="link danger" onClick={()=>void moderateReview(review.id,'rejected')}>Отклонить</button></div>}
        </article>)}
        {!reviews.length && <div className="empty card">Отзывов пока нет.</div>}</div>
        {role==='client'&&<section className="card form-card">
          <h2>Оставить отзыв</h2>
          <label>Завершённая процедура<select value={reviewAppointmentId} onChange={e=>setReviewAppointmentId(e.target.value)}><option value="">Выбери запись</option>{appointments.filter(item=>item.status==='completed').map(item=><option key={item.id} value={item.id}>{item.service_name} · {moscowDateKeyFromApi(item.starts_at)}</option>)}</select></label>
          <label>Оценка<div className="rating-input">{[1,2,3,4,5].map(n=><button type="button" key={n} className={n<=reviewRating?'on':''} onClick={()=>setReviewRating(n)} aria-label={n+' из 5'}>★</button>)}</div></label>
          <label>Комментарий<textarea value={reviewComment} onChange={e=>setReviewComment(e.target.value)} maxLength={1000} placeholder="Расскажи о своих впечатлениях…"/></label>
          <button className="btn btn-dark wide" disabled={!reviewAppointmentId} onClick={()=>void submitReview()}>Отправить отзыв</button>
        </section>}
        {reviewMessage&&<div className="note">{reviewMessage}</div>}
      </>}

      {/* ---------------- NOTIFICATIONS ---------------- */}
      {page === 'notifications' && <>
        <TopBar title="Уведомления" onBack={back}/>
        <div className="menu card notifications">
          {([['calendar','Напоминание о записи','Мы напомним о визите за день до процедуры'],['gift','Бонусы и скидки','Новые предложения студии появятся здесь'],['heart','Спасибо!','За доверие и выбор SONLASH Studio ♡']] as [IconName,string,string][]).map(([icon,title,text])=><div className="notification" key={title}><Icon name={icon}/><span><b>{title}</b><small>{text}</small></span></div>)}
        </div>
      </>}

      {/* ---------------- MASTER: CALENDAR ---------------- */}
      {page === 'calendar' && <>
        <TopBar title="Календарь" onBack={back} action={<button className="icon-button" onClick={()=>void refreshAppointments()} aria-label="Обновить"><Icon name="refresh" size={22}/></button>}/>
        <div className="week-toolbar"><button className="icon-button" onClick={()=>setCalendarFocus(shiftDate(calendarFocus,-7))} aria-label="Предыдущая неделя"><Icon name="back" size={18}/></button><b>{dayMonth(weekStart)} — {dayMonth(shiftDate(weekStart,6))}</b><button className="icon-button" onClick={()=>setCalendarFocus(shiftDate(calendarFocus,7))} aria-label="Следующая неделя"><Icon name="arrow" size={18}/></button></div>
        <button className="chip active today-chip" onClick={()=>setCalendarFocus(moscowDateKey())}>Сегодня</button>
        <div className="stack">{weekDates.map(date=>{const dayItems=calendarAppointments.filter(item=>moscowDateKeyFromApi(item.starts_at)===date).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));return <section className={date===todayKey?'card week-day today':'card week-day'} key={date}>
          <div className="week-day-head"><b>{weekdayShort(date)}, {dayMonth(date)}</b><small>{dayItems.length?dayItems.length+' '+plural(dayItems.length,'запись','записи','записей'):'Свободно'}</small></div>
          {dayItems.map(item=><div className="schedule-row" key={item.id}><span className="time-chip">{moscowTime(item.starts_at)}</span><span className="schedule-who"><b>{item.first_name||'Клиент'}</b><small>{item.service_name}</small></span><span className={'pill pill-'+item.status}>{statusLabel(item.status)}</span></div>)}
        </section>;})}</div>
      </>}

      {/* ---------------- MASTER: CLIENTS ---------------- */}
      {page === 'clients' && <>
        <TopBar title="Клиенты" onBack={back}/>
        <div className="menu card">{clientRows.map(client=><div className="client-row" key={client.phone+client.name}><span className="avatar avatar-sm">{client.name[0]}</span><span><b>{client.name}</b><small>{client.phone} · {client.count} {plural(client.count,'визит','визита','визитов')}</small></span><small className="client-last">{moscowDateKeyFromApi(client.last)?dayMonth(moscowDateKeyFromApi(client.last)):''}</small></div>)}
        {!clientRows.length&&<div className="empty">Клиенты появятся после первых записей.</div>}</div>
      </>}

      {/* ---------------- MASTER: SETTINGS ---------------- */}
      {page === 'photos' && role === 'master' && isMasterAccount && <>
        <TopBar title="Фотографии" onBack={back}/>
        <PhotoManager gallery={gallery} services={serviceCatalog} initData={initData}/>
      </>}

      {page === 'settings' && <>
        <TopBar title="Настройки" onBack={back}/>
        <div className="menu card">
          {isMasterAccount && <button onClick={()=>go('photos')}><Icon name="image"/><span>Фотографии</span><Icon name="chevron" size={18} className="chev"/></button>}
          <button onClick={()=>go('services')}><Icon name="scissors"/><span>Услуги и цены</span><Icon name="chevron" size={18} className="chev"/></button>
          <button onClick={()=>go('reviews')}><Icon name="star"/><span>Отзывы</span><Icon name="chevron" size={18} className="chev"/></button>
          <button onClick={()=>go('appointments')}><Icon name="calendar"/><span>Все записи</span><Icon name="chevron" size={18} className="chev"/></button>
          <button onClick={switchMode}><Icon name="heart"/><span>Клиентская страница</span><Icon name="chevron" size={18} className="chev"/></button>
        </div>
        <section className="card form-card">
          <h2>Рабочее расписание</h2>
          {['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'].map((d,i)=>{const day=workingHours.find(x=>x.weekday===(i+1)%7);if(!day)return null;return <div className="hours-row" key={d}>
            <b>{d}</b>
            <input aria-label={d+' начало'} type="time" value={day.startTime} onChange={e=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,startTime:e.target.value}:x))} disabled={!day.isWorking}/>
            <input aria-label={d+' окончание'} type="time" value={day.endTime} onChange={e=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,endTime:e.target.value}:x))} disabled={!day.isWorking}/>
            <button type="button" role="switch" aria-checked={day.isWorking} aria-label={d+(day.isWorking?' рабочий':' выходной')} className={day.isWorking?'toggle on':'toggle'} onClick={()=>setWorkingHours(old=>old.map(x=>x.weekday===day.weekday?{...x,isWorking:!x.isWorking}:x))}/>
          </div>;})}
          <button className="btn btn-dark wide" disabled={savingHours} onClick={()=>void saveWorkingHours()}>{savingHours?'Сохраняем…':'Сохранить расписание'}</button>
        </section>
        {apiMessage&&<div className="note">{apiMessage}</div>}
      </>}
    </main>

    {showTabbar && <nav className="tabbar">{tabs.map(t=><button key={t.id} className={activeTab===t.id?'active':''} onClick={()=>t.id==='booking'?openBooking():go(t.id, true)}><Icon name={t.icon} size={26}/><span>{t.label}</span></button>)}</nav>}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
export default App;
