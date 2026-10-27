import { useState } from 'react';
import { AccountActions } from './Account';
import { SpiketailLogo } from './SpiketailLogo';
import { CustomThemes } from './CustomThemes';
import { ThemeCard } from './ThemePicker';
import { premiumTier } from '../shared/tiers';
import { EVENT_COLORS } from '../shared/calendar';
import { availableThemes, themeName, DEFAULT_EVENT_COLORS, INTERVALS, localSlot } from '../shared/preferences';

export function Settings({account,onLogout,onName,data,onData,theme,onTheme,onBack}){
  const [section,setSection]=useState('account');
  return <main className="settings-page"><header className="settings-header"><SpiketailLogo/><button onClick={onBack}>← Back to calendar</button></header><div className="settings-layout"><nav className="settings-nav" aria-label="Settings sections"><h1>Settings</h1><button aria-current={section==='account'?'page':undefined} onClick={()=>setSection('account')}>Account settings</button><button aria-current={section==='themes'?'page':undefined} onClick={()=>setSection('themes')}>Theme settings</button></nav>
    <div className="settings-content">{section==='account'?<section className="panel"><p className="tier-eyebrow">YOUR ACCOUNT</p><h2>Account settings</h2><p className="muted">@{account.username}</p><AccountActions account={account} onLogout={onLogout} onName={onName}/></section>:<ThemeSettings account={account} data={data} onData={onData} theme={theme} onTheme={onTheme}/>}</div></div></main>;
}
function ThemeSettings({account,data,onData,theme,onTheme}){
  const tier=account.effectiveTier,paid=premiumTier(tier),themes=availableThemes(data,tier);
  const random=data.preferences?.random;
  const [colors,setColors]=useState(()=>data.preferences?.eventColors||DEFAULT_EVENT_COLORS);
  const [favorites,setFavorites]=useState(()=>random?.favorites||[]);
  const [message,setMessage]=useState('');
  const validFavorites=favorites.filter(id=>themes.includes(id));
  function configure(update){onData(old=>{
    const before=old.preferences?.random||{enabled:false,interval:24,favorites:[]};
    const next={...before,...update},slot=localSlot(new Date(),paid?next.interval:24);
    return {...old,preferences:{...old.preferences,random:{...next,seed:crypto.randomUUID(),startSlot:slot,lastSlot:slot}}};
  });}
  return <><section className="panel"><p className="tier-eyebrow">MAKE IT YOURS</p><h2>Theme settings</h2><p className="muted">Preferences sync across your devices.</p><label>Current theme<select value={theme} onChange={e=>onTheme(e.target.value)}>{themes.map(t=><option key={t} value={t}>{themeName(t,data)}</option>)}</select></label></section>
    <section className="panel"><h2>Event colors</h2>{paid?<><p className="muted">The default includes all nine Elements colors, Gold and Clay. Choose ten for a personalized palette. Your current theme’s color is always included once.</p><fieldset className="color-choices"><legend>Event color palette · {colors.length} selected</legend>{Object.entries(EVENT_COLORS).map(([name,color])=><label key={name}><input type="checkbox" checked={colors.includes(name)} onChange={e=>{setColors(e.target.checked?[...colors,name]:colors.filter(c=>c!==name));setMessage('');}}/><span className="color-swatch" style={{background:color}}/>{name}</label>)}</fieldset><div className="settings-buttons"><button className="primary" disabled={colors.length!==10} onClick={()=>{onData(old=>({...old,preferences:{...old.preferences,eventColors:colors}}));setMessage('Event palette updated.');}}>Save 10 colors</button><button onClick={()=>{onData(old=>{const preferences={...old.preferences};delete preferences.eventColors;return {...old,preferences};});setColors(DEFAULT_EVENT_COLORS);setMessage('Default event palette restored.');}}>Restore default 11</button></div>{message && <p role="status">{message}</p>}</>:<p className="muted">Free includes the nine Elements event colors. Premium and Pro can personalize this palette.</p>}</section>
    <section className="panel"><h2>Randomize theme</h2><label className="settings-toggle"><input type="checkbox" role="switch" checked={random?.enabled||false} onChange={e=>configure({enabled:e.target.checked,interval:paid?(random?.interval||24):24,favorites:tier==='pro'?(random?.favorites||[]):[]})}/>Automatically change my theme</label><p className="muted">Off by default. Changes follow your device’s local clock, starting at midnight. You can choose another theme anytime; randomization resumes at the next boundary. A closed app catches up when reopened.</p>
      <label>Change theme every<select value={paid?(random?.interval||24):24} disabled={!paid} onChange={e=>configure({interval:Number(e.target.value)})}>{(paid?INTERVALS:[24]).map(hours=><option key={hours} value={hours}>{hours} hours{hours===24?' · midnight':''}</option>)}</select></label>
      <p className="muted">Every available theme is used before repeating. Free cycles through nine; larger pools use at least ten. A Pro favorites list cycles through all selected themes.</p>
      {tier==='pro' && <><fieldset className="favorite-choices"><legend>Favorites · optional, choose 2–10</legend>{themes.map(id=><label key={id}><input type="checkbox" checked={favorites.includes(id)} onChange={e=>setFavorites(e.target.checked?[...favorites,id]:favorites.filter(t=>t!==id))}/>{themeName(id,data)}</label>)}</fieldset><div className="settings-buttons"><button disabled={validFavorites.length<2||validFavorites.length>10} onClick={()=>configure({favorites:validFavorites})}>Use favorite themes</button><button onClick={()=>{setFavorites([]);configure({favorites:[]});}}>Use all themes</button></div><p className="muted">Currently using {random?.favorites.length?random.favorites.length+' favorites':'all available themes'}.</p></>}
    </section>
    {tier==='pro' && <section className="panel" role="radiogroup" aria-label="Custom themes"><CustomThemes data={data} onData={onData} renderTheme={(t,i)=><ThemeCard initialFocus={i===0&&!theme.startsWith('custom:')} name={t.id} custom={t} selected={theme===t.id} onSelect={onTheme}/>}/></section>}
  </>;
}
