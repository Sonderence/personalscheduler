import { useEffect, useRef, useState } from 'react';
import App from './App';
import { ThemePicker } from './ThemePicker';
import { ThemeSettings } from './Settings';
import { SpiketailLogo } from './SpiketailLogo';
import { useDialogFocus } from './useDialogFocus';
import { previewData } from '../shared/preview';
import { randomizedData } from '../shared/preferences';
import './account.css';
import './tiers.css';
import './settings.css';
import './preview.css';

export function Preview(){
  // Memory only: no account/API requests, cookies, localStorage, or sessionStorage.
  const [data,setData]=useState(previewData),[menu,setMenu]=useState(false),[mode,setMode]=useState('');
  const profileRef=useRef(null);
  useDialogFocus();
  useEffect(()=>{document.title='Try Spiketail — Interactive preview';let robots=document.querySelector('meta[name="robots"]');if(!robots){robots=document.createElement('meta');robots.name='robots';document.head.append(robots);}robots.content='noindex, follow';},[]);
  useEffect(()=>{document.documentElement.dataset.theme=data.theme;},[data.theme]);
  useEffect(()=>{const tick=()=>setData(old=>randomizedData(old,'free'));const timer=setInterval(tick,15000);window.addEventListener('focus',tick);return()=>{clearInterval(timer);window.removeEventListener('focus',tick);};},[]);
  useEffect(()=>{const outside=e=>{if(!profileRef.current?.contains(e.target))setMenu(false);};const escape=e=>{if(e.key==='Escape')setMenu(false);};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};},[]);
  const onTheme=theme=>setData(old=>({...old,theme}));
  function open(next){setMenu(false);setMode(next);}
  const controls=<div className="profile" ref={profileRef}><button aria-expanded={menu} onClick={()=>setMenu(v=>!v)}>Explore ▾</button>{menu&&<section className="profile-menu panel" aria-label="Preview options"><button onClick={()=>open('themes')}>Choose theme</button><button onClick={()=>open('settings')}>Theme settings</button><button onClick={()=>open('history')}>Completion history</button><button onClick={()=>open('reset')}>Reset preview</button><a href="/about">Product overview</a></section>}</div>;
  return <><section className="preview-notice" aria-label="Interactive preview"><div><strong>Try Spiketail</strong><p>Explore the Free features with fictional sample data. This is a limited preview of the full experience: no account, private sync, or paid features. Changes stay in this tab’s memory and reset when you refresh or close it. No sign-in required.</p></div><a href="/about">About Spiketail</a></section>
    {mode==='settings'?<main className="settings-page"><header className="settings-header"><SpiketailLogo/><button onClick={()=>setMode('')}>← Back to calendar</button></header><ThemeSettings account={{effectiveTier:'free'}} data={data} onData={setData} theme={data.theme} onTheme={onTheme} temporary/></main>:<App data={data} setData={setData} profile={controls} tier="free" temporary/>}
    {mode==='themes'&&<ThemePicker theme={data.theme} onTheme={onTheme} onClose={()=>setMode('')} data={data} tier="free" temporary/>}
    {mode==='history'&&<div className="backdrop"><section className="dialog" role="dialog" aria-modal="true" aria-label="Completion history"><button aria-label="Close" onClick={()=>setMode('')}>×</button><h2>Completion history</h2><p className="muted">Only activity from this preview. It resets on refresh.</p>{data.history.length?<ul>{data.history.slice().reverse().map(h=><li key={h.id}>{h.title} · {h.date}</li>)}</ul>:<p>No completed tasks yet.</p>}</section></div>}
    {mode==='reset'&&<div className="backdrop"><section className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="preview-reset-title"><div className="heading"><h2 id="preview-reset-title">Reset preview?</h2><button aria-label="Close" onClick={()=>setMode('')}>×</button></div><p>This removes your preview changes and restores the fictional sample calendar. It does not affect any Spiketail account.</p><div className="row actions"><button onClick={()=>setMode('')}>Cancel</button><button className="primary" onClick={()=>{setData(previewData());setMode('');}}>Reset preview</button></div></section></div>}
  </>;
}
