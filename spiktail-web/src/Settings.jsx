import { TagManager } from './Tags';
import { EventNotificationSettings } from './Reminders';
import { useState } from 'react';
import { AccountActions } from './Account';
import { SpiketailLogo } from './SpiketailLogo';
import { CustomThemes } from './CustomThemes';
import { ThemeCard } from './ThemePicker';
import { premiumTier } from '../shared/tiers';
import { EVENT_COLORS } from '../shared/calendar';
import { availableThemes, themeName, DEFAULT_EVENT_COLORS, INTERVALS, localSlot } from '../shared/preferences';

export function Settings({account,onLogout,onName,data,onData,theme,onTheme,onBack,initialSection='account'}){
  const [section,setSection]=useState(initialSection);
  return <main className="settings-page"><header className="settings-header"><SpiketailLogo/><button onClick={onBack}>← Back to calendar</button></header><div className="settings-layout"><nav className="settings-nav" aria-label="Settings sections"><h1>Settings</h1><button aria-current={section==='account'?'page':undefined} onClick={()=>setSection('account')}>Account settings</button><button aria-current={section==='themes'?'page':undefined} onClick={()=>setSection('themes')}>Theme settings</button><button aria-current={section==='notifications'?'page':undefined} onClick={()=>setSection('notifications')}>Notifications &amp; reminders</button><button aria-current={section==='tags'?'page':undefined} onClick={()=>setSection('tags')}>Tags</button></nav>
    <div className="settings-content">{section==='account'?<section className="panel"><p className="tier-eyebrow">YOUR ACCOUNT</p><h2>Account settings</h2><p className="muted">@{account.username}</p><AccountActions account={account} onLogout={onLogout} onName={onName}/></section>:section==='tags'?<TagManager data={data} onData={onData} tier={account.effectiveTier}/>:section==='notifications'?<NotificationSettings account={account} data={data} onData={onData}/>:<ThemeSettings account={account} data={data} onData={onData} theme={theme} onTheme={onTheme}/>}</div></div></main>;
}
export function ThemeSettings({account,data,onData,theme,onTheme,temporary=false}){
  const tier=account.effectiveTier,paid=premiumTier(tier),themes=availableThemes(data,tier);
  const random=data.preferences?.random;
  const [colors,setColors]=useState(()=>data.preferences?.eventColors||DEFAULT_EVENT_COLORS);
  const [favorites,setFavorites]=useState(()=>random?.favorites?.length?random.favorites:null);
  const [message,setMessage]=useState('');
  const validFavorites=(favorites??themes).filter(id=>themes.includes(id));
  function configure(update){onData(old=>{
    const before=old.preferences?.random||{enabled:false,interval:24,favorites:[]};
    const next={...before,...update},slot=localSlot(new Date(),paid?next.interval:24);
    return {...old,preferences:{...old.preferences,random:{...next,seed:crypto.randomUUID(),startSlot:slot,lastSlot:slot}}};
  });}
  return <><section className="panel"><p className="tier-eyebrow">MAKE IT YOURS</p><h2>Theme settings</h2><p className="muted">{temporary?'Preview preferences are temporary and reset on refresh.':'Preferences sync across your devices.'}</p><label>Current theme<select value={theme} onChange={e=>onTheme(e.target.value)}>{themes.map(t=><option key={t} value={t}>{themeName(t,data)}</option>)}</select></label></section>
    <section className="panel"><h2>Event colors</h2>{paid?<><p className="muted">Start with the nine Elements colors, then choose any 1–18 colors. Your current theme’s default color is always included once. Existing events keep their saved colors.</p><fieldset className="color-choices"><legend>Event color palette · {colors.length} selected</legend>{Object.entries(EVENT_COLORS).map(([name,color])=><label key={name}><input type="checkbox" checked={colors.includes(name)} disabled={colors.includes(name)&&colors.length===1} title={colors.includes(name)&&colors.length===1?'Keep at least one event color selected.':undefined} onChange={e=>{setColors(e.target.checked?[...colors,name]:colors.filter(c=>c!==name));setMessage('');}}/><span className="color-swatch" style={{background:color}}/>{name}</label>)}</fieldset><div className="settings-buttons"><button className="primary" disabled={colors.length<1||colors.length>Object.keys(EVENT_COLORS).length} onClick={()=>{onData(old=>({...old,preferences:{...old.preferences,eventColors:colors}}));setMessage('Event palette updated.');}}>Save colors</button><button onClick={()=>{onData(old=>{const preferences={...old.preferences};delete preferences.eventColors;return {...old,preferences};});setColors(DEFAULT_EVENT_COLORS);setMessage('Default event palette restored.');}}>Restore default 9</button></div>{message && <p role="status">{message}</p>}</>:<p className="muted">Free includes the nine Elements event colors. Premium and Pro can personalize this palette.</p>}</section>
    <section className="panel"><h2>Randomize theme</h2><label className="settings-toggle"><input type="checkbox" role="switch" checked={random?.enabled||false} onChange={e=>configure({enabled:e.target.checked,interval:paid?(random?.interval||24):24,favorites:tier==='pro'?(random?.favorites||[]):[]})}/>Automatically change my theme</label><p className="muted">Off by default. Changes follow your device’s local clock, starting at midnight. You can choose another theme anytime; randomization resumes at the next boundary. A closed app catches up when reopened.</p>
      {!paid && <p id="free-theme-interval" className="muted">Free changes themes every 24 hours at midnight. More frequent changes require Premium or Pro.</p>}
      <label>Change theme every<select aria-describedby={!paid?'free-theme-interval':undefined} title={!paid?'More frequent changes require Premium or Pro.':undefined} value={paid?(random?.interval||24):24} disabled={!paid} onChange={e=>configure({interval:Number(e.target.value)})}>{(paid?INTERVALS:[24]).map(hours=><option key={hours} value={hours}>{hours} hours{hours===24?' · midnight':''}</option>)}</select></label>
      <p className="muted">Each cycle chooses nine different themes, or every selected theme when the pool is smaller than nine, then reshuffles.</p>
      {tier==='pro' && <><fieldset className="favorite-choices"><legend>Favorites · choose 2 or more</legend>{themes.map(id=><label key={id}><input type="checkbox" checked={validFavorites.includes(id)} disabled={validFavorites.includes(id)&&validFavorites.length===2} title={validFavorites.includes(id)&&validFavorites.length===2?'Keep at least two favorite themes selected.':undefined} onChange={e=>setFavorites(e.target.checked?[...validFavorites,id]:validFavorites.filter(t=>t!==id))}/>{themeName(id,data)}</label>)}</fieldset><div className="settings-buttons"><button disabled={validFavorites.length<2} onClick={()=>{const all=validFavorites.length===themes.length;configure({favorites:all?[]:validFavorites});if(all)setFavorites(null);}}>Use favorite themes</button><button onClick={()=>{setFavorites(null);configure({favorites:[]});}}>Use all themes</button></div><p className="muted">Currently using {random?.favorites.length?random.favorites.length+' favorites':'all available themes'}.</p></>}
    </section>
    {tier==='pro' && <section className="panel" role="radiogroup" aria-label="Custom themes"><CustomThemes data={data} onData={onData} renderTheme={(t,i)=><ThemeCard initialFocus={i===0&&!theme.startsWith('custom:')} name={t.id} custom={t} selected={theme===t.id} onSelect={onTheme}/>}/></section>}
  </>;
}

function NotificationSettings({account,data,onData}){
  const paid=premiumTier(account.effectiveTier);
  return <><section className="panel"><p className="tier-eyebrow">YOUR PREFERENCES</p><h2>Notifications &amp; reminders</h2><h3>Daily agenda</h3>{paid?<><label className="settings-toggle"><input type="checkbox" role="switch" checked={data.preferences?.agenda?.bannerEnabled!==false} onChange={e=>{const bannerEnabled=e.target.checked;onData(old=>({...old,preferences:{...old.preferences,agenda:{...old.preferences?.agenda,bannerEnabled}}}));}}/>Show daily agenda reminder banner</label><p className="muted">On your first eligible calendar visit between 4 AM and 6 PM local time, a quiet banner offers to open today’s Day view. It appears once per account per day, across devices.</p><p className="muted">Turning this off hides only the reminder banner. Your daily agenda remains available in Day view, where you can expand or collapse it.</p></>:<p className="muted">The daily agenda and its reminder banner are included with Premium and Pro.</p>}</section><EventNotificationSettings tier={account.effectiveTier}/></>;
}
