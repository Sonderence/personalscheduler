import { useMemo } from 'react';

const common=['UTC','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','America/Phoenix','America/Anchorage','Pacific/Honolulu','Europe/London','Europe/Paris','Asia/Kolkata','Asia/Tokyo','Australia/Sydney'];
const names={'UTC':'UTC','America/New_York':'Eastern Time — New York','America/Chicago':'Central Time — Chicago','America/Denver':'Mountain Time — Denver','America/Los_Angeles':'Pacific Time — Los Angeles','America/Phoenix':'Arizona — Phoenix','America/Anchorage':'Alaska — Anchorage','Pacific/Honolulu':'Hawaii — Honolulu'};
export function TimeZoneSelect({label,value,onChange,disabled=false}){
  const device=Intl.DateTimeFormat().resolvedOptions().timeZone;
  const options=useMemo(()=>{
    let supported=common;try{if(Intl.supportedValuesOf)supported=Intl.supportedValuesOf('timeZone');}catch{/* Keep device and saved zones available in older browsers. */}
    return [...new Set(['UTC',device,value,...supported].filter(Boolean))].map(zone=>({zone,label:(names[zone]||zone.replaceAll('_',' ').replaceAll('/',' / '))+(zone===device?' · This device':'')})).sort((a,b)=>a.label.localeCompare(b.label));
  },[device,value]);
  return <label>{label}<select value={value} disabled={disabled} onChange={e=>onChange(e.target.value)}>{options.map(option=><option key={option.zone} value={option.zone}>{option.label}</option>)}</select></label>;
}
