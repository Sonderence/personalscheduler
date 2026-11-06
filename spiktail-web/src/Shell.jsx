import { ReminderProvider } from './Reminders';
import { TagsPage } from './Tags';
import { useCallback, useEffect, useRef, useState } from 'react';
import App from './App';
import { Auth, Profile } from './Account';
import { api } from './api';
import { normalizeLegacy, mergeImport } from '../shared/import';
import './account.css';
import './tiers.css';
import './settings.css';
import { useDialogFocus } from './useDialogFocus';
import { Admin } from './Admin';
import { visibleTheme } from '../shared/tiers';
import { Settings } from './Settings';
import { customThemes, customPalette, randomizedData } from '../shared/preferences';

export default function Shell() {
  useDialogFocus();
  const [account,setAccount]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [generation,setGeneration]=useState(0);
  const login=useCallback(async()=>{const next=await api('/account');setAccount(next);setGeneration(n=>n+1);setError('');},[]);
  useEffect(()=>{let alive=true;api('/account').then(a=>{if(alive)setAccount(a);}).catch(e=>{if(alive && e.status!==401)setError(e.message);}).finally(()=>{if(alive)setLoading(false);});
    function expired(){setAccount(null);} window.addEventListener('session-expired',expired);
    return()=>{alive=false;window.removeEventListener('session-expired',expired);};},[]);
  useEffect(()=>{if(!account)document.documentElement.dataset.theme='Spiketail';},[account]);
  if(loading)return <p className="auth-shell" role="status">Loading Spiketail…</p>;
  if(error)return <main className="auth-shell"><p role="alert">{error}</p><button onClick={()=>window.location.reload()}>Retry</button></main>;
  if(account && window.location.pathname.replace(/\/$/,'')==='/admin')return account.role==='admin' ? <Admin account={account} onAccount={setAccount} onLogout={()=>setAccount(null)}/> : <main className="auth-shell panel"><h1>Admin access required</h1><p>This page is available only to the owner account.</p><a href="/">Back to calendar</a></main>;
  return account ? <CalendarAccount key={generation} account={account} onAccount={setAccount} onLogout={()=>setAccount(null)}/> : <Auth onLogin={login}/>;
}
function CalendarAccount({account,onAccount,onLogout}) {
  const [data,setData]=useState(null);
  const [reminderTarget,setReminderTarget]=useState(()=>{const date=new URLSearchParams(window.location.search).get('reminderDate');return /^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date?{date}:null;});
  function openReminder(reminder){setReminderTarget({...reminder});window.history.pushState({},'','/');setSettings(false);setTagsPage(false);}

  const [settingsSection,setSettingsSection]=useState(()=>new URLSearchParams(window.location.search).get('section')==='notifications'?'notifications':'account');
  const [tagsPage,setTagsPage]=useState(()=>window.location.pathname.replace(/\/$/,'')==='/tags');
  const [settings,setSettings]=useState(()=>window.location.pathname.replace(/\/$/,'')==='/settings');
  useEffect(()=>{const pop=()=>{setSettings(window.location.pathname.replace(/\/$/,'')==='/settings');setTagsPage(window.location.pathname.replace(/\/$/,'')==='/tags');};window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[]);
  function navigateSettings(open){window.history.pushState({},'',open?'/settings':'/');setSettings(open);setTagsPage(false);window.scrollTo(0,0);}
  function navigateTags(open){window.history.pushState({},'',open?'/tags':'/');setTagsPage(open);setSettings(false);window.scrollTo(0,0);}
  const [status,setStatus]=useState('Loading calendar…');
  const [savedData,setSavedData]=useState('');
  const [conflict,setConflict]=useState(false);
  const [retry,setRetry]=useState(0);
  const [importMessage,setImportMessage]=useState('');
  const [confirmSkipImport,setConfirmSkipImport]=useState(false);
  const state=useRef({data:null,revision:0,saved:'',saving:false,conflict:false,alive:true,epoch:0});
  const [hasLegacy,setHasLegacy]=useState(()=>{try{return Boolean(localStorage.getItem('spiketail'));}catch{return false;}});
  const change=useCallback(update=>{
    const s=state.current;
    const next=typeof update==='function' ? update(s.data):update;
    if(JSON.stringify(next)!==JSON.stringify(s.data)){s.data=next;setData(next);setStatus(s.saving?'Saving…':JSON.stringify(next)===s.saved?'Synced':'Unsaved changes');}
  },[]);
  useEffect(()=>{
    const s=state.current;s.alive=true;const epoch=++s.epoch;
    const live=()=>s.alive && epoch===s.epoch;
    async function refresh(){
      if(s.saving || s.conflict || (s.data && JSON.stringify(s.data)!==s.saved))return;
      try{const row=await api('/state');if(!live() || s.saving || s.conflict || (s.data && JSON.stringify(s.data)!==s.saved))return;
        s.data=row.data;s.revision=row.revision;s.saved=JSON.stringify(row.data);setSavedData(s.saved);setData(row.data);setStatus('Synced');
      }catch(e){if(live())setStatus(e.message);}
    }
    refresh();const timer=setInterval(refresh,10000);
    window.addEventListener('focus',refresh);
    return()=>{s.alive=false;clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[]);
  useEffect(()=>{
    const s=state.current;
    if(!data || s.conflict || JSON.stringify(data)===s.saved)return;
    const timer=setTimeout(async()=>{
      if(s.saving)return;
      s.saving=true;const sent=JSON.stringify(s.data);
      try{const row=await api('/state',{data:JSON.parse(sent),revision:s.revision,timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone},'PUT');
        if(!s.alive)return;s.revision=row.revision;s.saved=sent;setSavedData(sent);setStatus(sent===JSON.stringify(s.data)?'Synced':'Saving…');
      }catch(e){if(s.alive){if(e.status===409){s.conflict=true;setConflict(true);}setStatus(e.message);}}
      finally{s.saving=false;if(s.alive && s.saved===sent && JSON.stringify(s.data)!==sent)setRetry(n=>n+1);}
    },700);
    return()=>clearTimeout(timer);
  },[data,retry]);
  const selectedCustom=data && account.effectiveTier==='pro' && customThemes(data).find(t=>t.id===data.theme);
  const effectiveTheme=selectedCustom?data.theme:data?visibleTheme(data.theme,account.effectiveTier):'Spiketail';
  useEffect(()=>{
    const root=document.documentElement;
    if(data)root.dataset.theme=selectedCustom?'Custom':effectiveTheme;
    const palette=selectedCustom?customPalette(selectedCustom):null;
    if(palette)for(const [key,value] of Object.entries(palette))root.style.setProperty('--'+key,value);
    return()=>{if(palette)for(const key of Object.keys(palette))root.style.removeProperty('--'+key);};
  },[data,effectiveTheme,selectedCustom]);
  useEffect(()=>{
    function tick(){const s=state.current;if(!s.data||s.conflict)return;const next=randomizedData(s.data,account.effectiveTier);if(next!==s.data)change(next);}
    tick();const timer=setInterval(tick,15000);window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
    return()=>{clearInterval(timer);window.removeEventListener('focus',tick);document.removeEventListener('visibilitychange',tick);};
  },[data,account.effectiveTier,change]);
  useEffect(()=>{
    let last=0;
    function active(e){if(!e.isTrusted || document.visibilityState!=='visible' || Date.now()-last<30000)return;
      last=Date.now();api('/activity',{timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone}).catch(err=>setStatus(err.message));}
    for(const e of ['pointerdown','keydown','touchstart','wheel'])window.addEventListener(e,active,{passive:true});
    return()=>{for(const e of ['pointerdown','keydown','touchstart','wheel'])window.removeEventListener(e,active);};
  },[]);
  useEffect(()=>{function leave(e){if(JSON.stringify(state.current.data)!==state.current.saved){e.preventDefault();e.returnValue='';}}
    window.addEventListener('beforeunload',leave);return()=>window.removeEventListener('beforeunload',leave);},[]);
  function download(){const url=URL.createObjectURL(new Blob([JSON.stringify(state.current.data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='spiketail-unsaved.json';a.click();URL.revokeObjectURL(url);}
  async function resolve(keepLocal){try{const row=await api('/state');const s=state.current;s.revision=row.revision;s.saved=JSON.stringify(row.data);setSavedData(s.saved);s.conflict=false;setConflict(false);if(!keepLocal){s.data=row.data;setData(row.data);setStatus('Synced');}setRetry(n=>n+1);}catch(e){setStatus(e.message);}}
  if(!data)return <main className="auth-shell"><p role="status">{status}</p><button onClick={()=>window.location.reload()}>Retry</button></main>;
  const profile=<Profile account={account} onLogout={onLogout} onName={name=>onAccount({...account,name})} theme={effectiveTheme} onTheme={theme=>change(old=>({...old,theme}))} history={data.history} data={data} onData={change} onTags={()=>navigateTags(true)} onSettings={()=>{setSettingsSection('account');navigateSettings(true);}} hasUnsaved={JSON.stringify(data)!==savedData}/>;
  return <ReminderProvider onOpen={openReminder}>
    <div className="sync-bar" role="status">{status}{status!=='Synced' && <><button onClick={download}>Download unsaved copy</button><button onClick={()=>setRetry(n=>n+1)}>Retry save</button></>}</div>
    {account.role==='admin' && <div className="tier-preview-bar"><span><strong>Admin</strong> · {account.previewTier?`Previewing ${account.effectiveTier}`:'Pro owner experience'}</span><a href="/admin">Admin controls · Return to Pro</a></div>}
    {conflict && <section className="sync-bar panel" role="alert"><p>Another device saved changes. Download your unsaved copy before choosing which version to keep.</p><button onClick={()=>resolve(false)}>Use cloud version</button><button onClick={()=>resolve(true)}>Replace cloud with this version</button></section>}
    {hasLegacy && !data.importDismissed && <section className="sync-bar panel"><p>This browser has an older local calendar. Import it into @{account.username}? Existing account items with the same ID take priority.</p><button onClick={()=>{try{const imported=normalizeLegacy(JSON.parse(localStorage.getItem('spiketail')));change(old=>mergeImport(old,imported));setHasLegacy(false);setImportMessage('Browser data added. It will sync with your next save. The original browser copy is retained.');}catch(e){setImportMessage(e.message);}}}>Import browser data</button><button onClick={()=>setHasLegacy(false)}>Not now</button><button onClick={()=>setConfirmSkipImport(true)}>Don’t Import</button></section>}
    {confirmSkipImport && <div className="backdrop"><section className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="skip-import-title" aria-describedby="skip-import-description"><div className="heading"><h2 id="skip-import-title">Stop asking to import?</h2><button aria-label="Close" onClick={()=>setConfirmSkipImport(false)}>×</button></div><p id="skip-import-description">If you choose Yes, this account will no longer be asked to import browser data, including on other devices. Nothing will be imported or deleted. Your existing browser data will remain on this browser.</p><div className="row actions"><button onClick={()=>setConfirmSkipImport(false)}>No, keep asking</button><button className="primary" onClick={()=>{change(old=>({...old,importDismissed:true}));setConfirmSkipImport(false);setImportMessage('Import prompts turned off for this account. Your browser data has not been changed.');}}>Yes, don’t ask again</button></div></section></div>}
    {importMessage && <p className="sync-bar" role="status">{importMessage}</p>}
    {tagsPage?<TagsPage data={data} onData={change} tier={account.effectiveTier} onBack={()=>navigateTags(false)} onManage={()=>{setSettingsSection('tags');navigateSettings(true);}}/>:settings?<Settings initialSection={settingsSection} account={account} onLogout={onLogout} onName={name=>onAccount({...account,name})} data={data} onData={change} theme={effectiveTheme} onTheme={theme=>change(old=>({...old,theme}))} onBack={()=>navigateSettings(false)}/>:<App data={{...data,theme:effectiveTheme}} setData={change} profile={profile} tier={account.effectiveTier} reminderTarget={reminderTarget} onReminderSettings={()=>{setSettingsSection('notifications');navigateSettings(true);}}/>}
  </ReminderProvider>;
}
