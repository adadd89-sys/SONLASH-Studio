import { useState, useEffect, useRef } from 'react';

type Photo = {slot: string; caption: string; version: string};
const photoURL = (p: Photo) => '/api/photos/' + p.version;
const works = Array.from({length:12}, (_, i) => 'work:' + String(i+1).padStart(2,'0'));

export function usePhotos() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [status, setStatus] = useState<'loading'|'ready'|'error'>('loading');
  const [revision, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    fetch('/api/photos', {signal:controller.signal, cache:'no-store'})
      .then(async r => {
        if (!r.ok) throw new Error();
        const data = await r.json();
        if (!Array.isArray(data.photos)) throw new Error();
        if (!controller.signal.aborted) { setPhotos(data.photos); setStatus('ready'); }
      }).catch(() => { if (!controller.signal.aborted) setStatus('error'); });
    return () => controller.abort();
  },[revision]);
  const find = (slot:string) => photos.find(p => p.slot === slot);
  return {
    photos, status, find, reload: () => retry(x=>x+1),
    src(slot:string) { const p = find(slot); return p ? photoURL(p) : undefined; },
    update(slot:string, photo?:Photo) {
      setPhotos(old => [...old.filter(p=>p.slot!==slot), ...(photo?[photo]:[])].sort((a,b)=>a.slot.localeCompare(b.slot)));
    }
  };
}
type Gallery = ReturnType<typeof usePhotos>;

function PhotoStatus({gallery}:{gallery:Gallery}) {
  return gallery.status==='loading' ? <p className="note">Загружаем фотографии…</p> :
    <button className="note wide" onClick={gallery.reload}>Не удалось загрузить фото. Повторить</button>;
}

export function Portfolio({gallery}:{gallery:Gallery}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected,setSelected] = useState<Photo>();
  const items = gallery.photos.filter(p=>p.slot.startsWith('work:'));
  if (gallery.status !== 'ready') return <PhotoStatus gallery={gallery}/>;
  if (!items.length) return <p className="note">Мастер пока не добавил фотографии работ.</p>;
  return <>
    <div className="portfolio">{items.map((p,i)=>
      <button key={p.version} onClick={()=>{setSelected(p);dialog.current?.showModal();}}>
        <figure><img loading="lazy" src={photoURL(p)} alt={p.caption || 'Работа мастера '+(i+1)}/>
          {p.caption && <figcaption>{p.caption}</figcaption>}</figure>
      </button>)}</div>
    <dialog className="photo-dialog" ref={dialog} aria-label="Просмотр работы" onClick={()=>dialog.current?.close()}>
      {selected && <img src={photoURL(selected)} alt={selected.caption}/>}
      <button className="btn btn-dark wide">Закрыть</button>
    </dialog>
  </>;
}

// Decode and redraw before upload. This also removes the original EXIF location and filename.
async function compress(file:File) {
  if (file.size > 25*1024*1024) throw new Error('Выбери фото до 25 МБ.');
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode().catch(()=>{throw new Error('Не удалось открыть снимок. Попробуй JPEG, PNG или WebP.');});
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Не удалось обработать фото.');
    for (const edge of [1440,1120,900,720]) {
      const ratio = Math.min(1,edge/Math.max(image.naturalWidth,image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth*ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight*ratio));
      ctx.fillStyle = '#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const blob = await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));
      if (blob && blob.size<=512*1024) return blob;
    }
    throw new Error('Не удалось сжать снимок. Выбери другое фото.');
  } finally { URL.revokeObjectURL(url); }
}

type ManagerProps = {gallery:Gallery; initData:string; services:{id:string;name:string}[]};

export function PhotoManager({gallery,initData,services}:ManagerProps) {
  const [slot,setSlot] = useState('studio');
  const [draft,setDraft] = useState<Blob>();
  const [preview,setPreview] = useState('');
  const [caption,setCaption] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [confirmDelete,setConfirmDelete] = useState(false);
  const current = gallery.find(slot);
  const work = slot.startsWith('work:');
  const covers = [{id:'studio',name:'Главная'}, {id:'splash',name:'Заставка'}];
  useEffect(()=>{
    if (!draft) {setPreview('');return;}
    const url = URL.createObjectURL(draft);
    setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[draft]);
  function choose(id:string) {
    setSlot(id);setDraft(undefined);setConfirmDelete(false);setNotice('');
  }
  async function pick(file:File) {
    setBusy(true);setNotice('Обрабатываем фото…');setConfirmDelete(false);
    try { setDraft(await compress(file));setCaption(current?.caption || '');setNotice(''); }
    catch (e) {setNotice(e instanceof Error ? e.message : 'Ошибка обработки фото.');}
    finally {setBusy(false);}
  }
  async function save(remove=false) {
    if (busy || (remove ? !current : !draft)) return;
    setBusy(true);setNotice(remove?'Удаляем…':'Публикуем…');
    try {
      const query = new URLSearchParams({slot});
      if (current) query.set('version',current.version);
      if (work && !remove) query.set('caption',caption.trim());
      const response = await fetch('/api/admin/photos?'+query, {
        method:remove?'DELETE':'PUT',
        headers:{'x-telegram-init-data':initData,'content-type':'image/jpeg'},
        body:remove?undefined:draft
      });
      const result = await response.json();
      if (response.status===409) gallery.reload();
      if (!response.ok || (!remove && !result.version)) throw new Error(result.error || 'Ошибка сохранения.');
      gallery.update(slot,remove?undefined:result);
      setDraft(undefined);setNotice(remove?'Фото удалено':'Фото опубликовано');
    } catch (e) {setNotice(e instanceof Error ? e.message : 'Не удалось сохранить фото.');}
    finally {setBusy(false);setConfirmDelete(false);}
  }
  if (gallery.status!=='ready') return <PhotoStatus gallery={gallery}/>;
  const src = preview || gallery.src(slot);
  return <section className="photo-manager">
    <label>Где показать фото
      <select value={slot} disabled={busy} onChange={e=>choose(e.target.value)}>
        <optgroup label="Оформление">{covers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>
        <optgroup label="Услуги">{services.map(s=><option key={s.id} value={'service:'+s.id}>{s.name}</option>)}</optgroup>
        <optgroup label="Портфолио">{works.map((id,i)=><option key={id} value={id}>Работа {i+1} {gallery.find(id)?'• опубликована':''}</option>)}</optgroup>
      </select>
    </label>
    <div className={'photo-preview '+(slot==='studio'?'landscape':slot==='splash'?'portrait':'')}>
      {src?<img src={src} alt="Предпросмотр"/>:<span>Фото пока нет</span>}
    </div>
    <label className="btn photo-picker">{src?'Выбрать другое фото':'Выбрать фото'}
      <input type="file" accept="image/*" disabled={busy} onChange={e=>{
        const file=e.target.files?.[0];e.target.value='';if(file)void pick(file);
      }}/>
    </label>
    {draft && work && <label>Подпись к работе<input maxLength={80} value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Например, объём 2D"/></label>}
    {draft && <>
      <small>Фото станет доступно всем посетителям. Публикуй снимки клиентов только с их согласия.</small>
      <button className="btn btn-dark" disabled={busy} onClick={()=>save()}>{current?'Заменить фото':'Опубликовать фото'}</button>
      <button className="link" disabled={busy} onClick={()=>choose(slot)}>Отменить</button>
    </>}
    {current && !draft && (confirmDelete ? <>
      <b>Удалить фото из приложения?</b>
      <button className="btn btn-dark" disabled={busy} onClick={()=>save(true)}>Да, удалить</button>
      <button className="link" disabled={busy} onClick={()=>setConfirmDelete(false)}>Отменить</button>
    </> : <button className="link danger" disabled={busy} onClick={()=>setConfirmDelete(true)}>Удалить фото</button>)}
    <div role="status">{notice}</div>
    <h2 className="block-title">Портфолио</h2>
    <div className="photo-grid">{works.map((id,i)=><button key={id} disabled={busy} aria-label={'Работа '+(i+1)} aria-pressed={slot===id} onClick={()=>{choose(id);window.scrollTo(0,0);}}>
      {gallery.src(id)?<img src={gallery.src(id)} alt=""/>:'+'}
    </button>)}</div>
  </section>;
}
