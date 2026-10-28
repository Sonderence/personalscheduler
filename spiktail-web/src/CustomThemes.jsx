import { useState } from 'react';
import { ALL_THEMES } from '../shared/tiers';
import { THEME_PALETTES } from '../shared/theme-palettes';
import { THEME_EVENT_COLOR } from '../shared/calendar';
import { customPalette, customThemes, themeNameAvailable } from '../shared/preferences';

export function CustomThemes({data,onData,renderTheme}){
  const [editing,setEditing]=useState(false),[name,setName]=useState(''),[primary,setPrimary]=useState('Metal'),[secondary,setSecondary]=useState('Spiketail');
  const themes=customThemes(data),palette=customPalette({primary,secondary});
  const duplicate=Boolean(name.trim())&&!themeNameAvailable(name,data);
  function save(e){e.preventDefault();if(!palette||themes.length>=9||!themeNameAvailable(name,data))return;
    const theme={id:'custom:'+crypto.randomUUID(),name:name.trim(),primary,secondary};
    onData(old=>({...old,theme:theme.id,customThemes:[...customThemes(old),theme]}));setName('');setEditing(false);
  }
  function remove(id){onData(old=>{
    const r=old.preferences?.random,favorites=r?.favorites.filter(t=>t!==id);
    return {...old,theme:old.theme===id?'Spiketail':old.theme,customThemes:customThemes(old).filter(t=>t.id!==id),...(r?{preferences:{...old.preferences,random:{...r,favorites:favorites.length>=2?favorites:[]}}}:{})};
  });}
  return <section className="theme-collection custom-collection"><h3>Custom <span className="tier-tag premium-tag">Pro</span></h3><p className="muted">Your own combinations. Pair existing background and accent shades. {themes.length} of 9 themes.</p>
    <div className="theme-grid">{themes.map((t,i)=><div key={t.id}>{renderTheme(t,i)}<button className="text-link custom-delete" onClick={()=>remove(t.id)} aria-label={'Delete '+t.name}>Delete theme</button></div>)}</div>
    {!editing?<button disabled={themes.length>=9} onClick={()=>setEditing(true)}>Create custom theme</button>:<form className="custom-editor panel" onSubmit={save}><h4>Create a custom theme</h4>
      <label>Theme name<input required maxLength={40} aria-invalid={duplicate} aria-describedby={duplicate?'custom-theme-name-error':undefined} value={name} onChange={e=>setName(e.target.value)}/></label>
      {duplicate && <p id="custom-theme-name-error" className="error" role="alert">A theme with this name already exists. Choose another name.</p>}
      <div className="settings-two-columns"><label>Primary color · backgrounds<select value={primary} onChange={e=>{const next=e.target.value;setPrimary(next);if(!customPalette({primary:next,secondary}))setSecondary(ALL_THEMES.find(s=>customPalette({primary:next,secondary:s})));}}>{ALL_THEMES.map(t=><option key={t} value={t}>{t} · {THEME_PALETTES[t].bg}</option>)}</select></label>
      <label>Secondary color · accents<select value={secondary} onChange={e=>setSecondary(e.target.value)}>{ALL_THEMES.map(t=><option key={t} value={t} disabled={!customPalette({primary,secondary:t})}>{THEME_EVENT_COLOR[t]} · {THEME_PALETTES[t].accent}{!customPalette({primary,secondary:t})?' · low contrast':''}</option>)}</select></label></div>
      {palette && <div className="custom-sample" style={{background:palette.bg,color:palette.text,borderColor:palette.border}}><strong>{name||'Your theme'}</strong><span style={{background:palette.panel,color:palette.accent}}>A little more you.</span><span style={{background:palette.accent,color:palette['on-accent']}}>Sample button</span></div>}
      <p className="muted">Text and control borders use existing readable shades. No third accent color is added. Low-contrast combinations are unavailable.</p><div className="settings-buttons"><button type="button" onClick={()=>setEditing(false)}>Cancel</button><button className="primary" disabled={!palette||!name.trim()||duplicate}>Save theme</button></div>
    </form>}
  </section>;
}
