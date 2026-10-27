import { useEffect, useState } from 'react';
import { api } from './api';
import { SpiketailLogo } from './SpiketailLogo';

const tiers=[['free','The original experience','9 Elements themes','Calendar, tasks, history, and private sync'],['premium','A new world of color','18 Elements + Fantasy themes','Theme gallery, event palettes, and scheduled themes'],['pro','Your owner default','Everything in Premium','9 custom themes and a favorites rotation']];
export function Admin({account,onAccount,onLogout}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmed,setConfirmed]=useState(false);
  useEffect(()=>{let live=true;api('/admin').then(()=>{if(live)setConfirmed(true);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[]);
  async function change(tier){setBusy(true);setError('');try{const access=await api('/admin/preview',{tier:tier==='pro'?null:tier});onAccount({...account,...access});}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <main className="admin-page"><header className="admin-header"><a href="/" className="brand"><SpiketailLogo /></a><a href="/">← Back to calendar</a></header>
    <div className="admin-title"><p className="tier-eyebrow">OWNER WORKSPACE</p><h1>Admin controls</h1><p className="muted">Test the experience. Keep your keys.</p></div>
    <section className="admin-identity panel"><div><span className="tier-tag premium-tag">Permanent admin</span><h2>{account.name}</h2><p className="muted">@{account.username} · Actual tier: Pro</p></div><div className="admin-effective"><span className="muted">Current experience</span><strong>{account.effectiveTier || 'pro'}</strong>{account.previewTier && <span className="tier-tag">Session preview</span>}</div></section>
    <section aria-labelledby="preview-title"><div className="admin-section-heading"><div><h2 id="preview-title">Preview a tier</h2><p className="muted">Only this signed-in session changes. Other beta accounts stay on Free.</p></div><button className="primary" disabled={busy || !confirmed} onClick={()=>change('pro')}>Return to Pro</button></div>
      <div className="tier-grid">{tiers.map(([tier,title,themes,description])=><button key={tier} className={`tier-card ${account.effectiveTier===tier?'active':''}`} aria-pressed={account.effectiveTier===tier} disabled={busy || !confirmed} onClick={()=>change(tier)}><span className="tier-card-name">{tier[0].toUpperCase()+tier.slice(1)}<span aria-hidden="true">{account.effectiveTier===tier?'✓':'↗'}</span></span><strong>{title}</strong><span>{themes}</span><small>{description}</small></button>)}</div>
    </section>
    <section className="admin-safety panel"><h2>Your admin access stays put.</h2><ul><li>Your admin role is separate from the tier preview. Admin controls remain available in Free, Premium, and Pro.</li><li>A fresh login returns you to Pro. You can also use Return to Pro at any time.</li><li>Your saved Fantasy theme is kept while previewing Free; the calendar displays Spiketail until you return to an eligible tier or select a different theme.</li><li>The owner account is protected from in-app deletion and accidental removal from the beta list.</li></ul><p className="muted">Premium and Pro are owner-only test experiences. No subscriptions, billing, or upgrades are available to other users.</p></section>
    <AgendaMetrics/>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="admin-actions"><a className="admin-calendar-link" href="/">View calendar →</a><button onClick={async()=>{try{await api('/logout',{});onLogout();}catch(e){setError(e.message);}}}>Log out</button></div>
  </main>;
}

function AgendaMetrics(){
  const [metrics,setMetrics]=useState(null),[error,setError]=useState('');
  useEffect(()=>{let live=true;api('/admin/agenda-metrics').then(value=>{if(live)setMetrics(value);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[]);
  return <section className="panel agenda-metrics"><h2>Daily agenda reminder</h2><p className="muted">Account access and saved preferences. Owner tier previews do not change these totals. Enabled by default does not mean actively used.</p>{metrics?<dl>{[['Accounts with access','eligibleAccounts'],['Banner enabled','enabledAccounts'],['Banner disabled','disabledAccounts'],['Banner introductions · last 30 days','shownDays'],['Review my day · last 30 days','reviewedDays'],['Dismissed · last 30 days','dismissedDays']].map(([label,key])=><div key={key} style={{display:'contents'}}><dt>{label}</dt><dd>{metrics[key]}</dd></div>)}</dl>:<p className="muted" role="status">{error||'Loading reminder totals…'}</p>}</section>;
}
