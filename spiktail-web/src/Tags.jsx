import { useEffect, useMemo, useState } from 'react';
import { EVENT_COLORS, retainedTasks } from '../shared/calendar';
import { defaultColor, eventOptions } from '../shared/preferences';
import { cadence, deleteTag, removeTagAssignment, TAG_ITEM_LIMIT, activeTagCount, tagGroups, tagLimit, tagMembers, tagNameKey, tagsOf } from '../shared/tags';
import { premiumTier } from '../shared/tiers';
import { SpiketailLogo } from './SpiketailLogo';
import './tags.css';
const displayDate=date=>new Date(date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
const displayTime=time=>{const [h,m]=time.split(':').map(Number);return `${h%12||12}:${String(m).padStart(2,'0')} ${h<12?'AM':'PM'}`;};

export function TagPill({tag}){return tag?<span className="tag-pill" style={{'--tag-color':EVENT_COLORS[tag.color]}}>{tag.name}</span>:null;}
export function TagDeleteDialog({tag,data,onData,onClose}){
  const count=tagMembers(data,tag.id).length;
  return <div className="backdrop"><section className="dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-tag-title"><div className="heading"><h2 id="delete-tag-title">Delete {tag.name}?</h2><button aria-label="Close" onClick={onClose}>×</button></div><p>This removes the tag from {count} assigned {count===1?'item':'items'}, including recurring series. The events and tasks will remain, with their saved event colors.</p><div className="row actions"><button onClick={onClose}>Cancel</button><button className="danger" onClick={()=>{onData(old=>deleteTag(old,tag.id));onClose();}}>Delete tag</button></div></section></div>;
}
export function TagManager({data,onData,tier}){
  const [name,setName]=useState(''),[color,setColor]=useState(()=>defaultColor(data)),[pending,setPending]=useState(null),[message,setMessage]=useState('');
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const update=()=>setNow(new Date());const timer=setInterval(update,60000);window.addEventListener('focus',update);return()=>{clearInterval(timer);window.removeEventListener('focus',update);};},[]);
  const tags=tagsOf(data),limit=tagLimit(tier),choices=eventOptions(data,tier);
  const duplicate=tags.some(t=>tagNameKey(t.name)===tagNameKey(name));
  const valid=name.trim()&&Array.from(name).length<=12&&!duplicate;
  if(!premiumTier(tier))return <section className="panel"><h2>Tags</h2><p className="muted">Premium includes five tags. Pro includes ten. Events and tasks can each have one optional tag.</p></section>;
  function create(e){e.preventDefault();if(!valid||tags.length>=limit)return;onData(old=>({...old,tags:[...tagsOf(old),{id:'tag:'+crypto.randomUUID(),name:name.trim(),color}]}));setName('');setMessage('Tag created. Assign it when creating or editing an event or task.');}
  function remove(tag){if(tagMembers(data,tag.id).length)setPending(tag);else onData(old=>deleteTag(old,tag.id));}
  return <section className="panel"><p className="tier-eyebrow">OPTIONAL GROUPS</p><h2>Tags</h2><p className="muted">{tags.length} of {limit} tags · Up to {TAG_ITEM_LIMIT} active items per tag. Recurring series count once. Past events and completed tasks do not count. Choose the same color for multiple tags if you like.</p>
    {tags.length>limit&&<p className="muted">Your saved tags are retained. Remove tags until you are below your current tier’s limit before creating another.</p>}
    <ul className="tag-settings-list">{tags.map(tag=><li key={tag.id}><div><TagPill tag={tag}/><span className="muted">{activeTagCount(data,tag.id,now)}/{TAG_ITEM_LIMIT} active</span></div><button className="text-link" onClick={()=>remove(tag)} aria-label={'Delete tag '+tag.name}>Delete</button></li>)}</ul>
    <form onSubmit={create}><h3>Create a tag</h3><label>Tag name<input maxLength={24} required value={name} aria-invalid={Boolean(name)&&(!valid)} aria-describedby="tag-name-help" onChange={e=>{setName(Array.from(e.target.value).slice(0,12).join(''));setMessage('');}}/></label><p id="tag-name-help" className={duplicate?'error':'muted'} role={duplicate?'alert':undefined}>{duplicate?'A tag with this name already exists.':'Up to 12 characters. Names ignore capitalization and extra spaces when checking duplicates.'}</p>
      <label>Tag color<select value={color} onChange={e=>setColor(e.target.value)}>{(choices.includes(color)?choices:[...choices,color]).map(c=><option key={c} value={c} disabled={!choices.includes(c)}>{c}</option>)}</select></label><button className="primary" disabled={!valid||tags.length>=limit}>Create tag</button>
    </form>{message&&<p role="status">{message}</p>}{pending&&<TagDeleteDialog tag={pending} data={data} onData={onData} onClose={()=>setPending(null)}/>}
  </section>;
}
export function TagsPage({data,onData,tier,onBack,onManage}){
  const [now,setNow]=useState(()=>new Date()),[pending,setPending]=useState(null);
  useEffect(()=>{const update=()=>{const time=new Date();setNow(time);onData(old=>{const tasks=retainedTasks(old.tasks,time);return tasks.length===old.tasks.length?old:{...old,tasks};});};update();const timer=setInterval(update,60000);window.addEventListener('focus',update);return()=>{clearInterval(timer);window.removeEventListener('focus',update);};},[onData]);
  const groups=useMemo(()=>new Map(tagsOf(data).map(tag=>[tag.id,tagGroups(data,tag.id,now)])),[data,now]);
  function rows(items,tag){return <ul className="tag-items">{items.map(({field,item,nextDate,nextTime})=><li key={field+':'+item.id}><div><strong>{item.title}</strong>{nextDate&&<small>{item.global?'No date':displayDate(nextDate)+(field==='events'?' · '+displayTime(nextTime):'')}</small>}{cadence(item)&&<small><span aria-hidden="true">↻ </span>{cadence(item)}</small>}</div><button className="text-link" aria-label={'Remove '+item.title+' from '+tag.name} onClick={()=>onData(old=>removeTagAssignment(old,field,item.id))}>Remove from tag</button></li>)}</ul>;}
  return <main className="tags-page"><header className="tags-header"><div className="brand"><SpiketailLogo/></div><button onClick={onBack}>← Back to calendar</button></header><div className="heading"><h1>Tags</h1>{premiumTier(tier)&&<button onClick={onManage}>Manage tags</button>}</div>
    {!premiumTier(tier)?<p className="muted">Tags are included with Premium and Pro.</p>:<><p className="muted">Future and ongoing events, dated tasks and global tasks. Recurring items appear once with their next date. Removing an item here removes only its tag.</p>
    {!tagsOf(data).length&&<section className="panel"><h2>No tags yet</h2><p>Create tags in account settings, then optionally assign one to an event or task.</p><button className="primary" onClick={onManage}>Create tags in settings</button></section>}
    {tagsOf(data).map(tag=>{const group=groups.get(tag.id);return <section className="panel tag-group" key={tag.id}><div className="heading"><h2><TagPill tag={tag}/></h2><button className="text-link" aria-label={'Delete tag '+tag.name} onClick={()=>{if(tagMembers(data,tag.id).length)setPending(tag);else onData(old=>deleteTag(old,tag.id));}}>Delete tag</button></div><p className="muted">{group.events.length+group.daily.length+group.global.length}/{TAG_ITEM_LIMIT} active items</p>
      {[['events','Events'],['daily','Daily tasks'],['global','Global tasks']].map(([key,title])=><div key={key}><h3>{title}</h3>{group[key].length?rows(group[key],tag):<p className="muted">No {title.toLowerCase()} to show.</p>}</div>)}
    </section>;})}</>}
    {pending&&<TagDeleteDialog tag={pending} data={data} onData={onData} onClose={()=>setPending(null)}/>}
  </main>;
}
