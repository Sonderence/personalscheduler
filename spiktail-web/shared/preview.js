import { dateKey, nextDate } from './calendar.js';
import { makeRecurrence } from './recurrence.js';
// Fictional, freshly generated examples only. This module never reads account/browser data.
export function previewData(now=new Date()){
  const today=dateKey(now),tomorrow=nextDate(today);
  const event=(id,title,date,start,end,extra={})=>({id,type:'event',title,date,start,end,description:'Fictional sample — edit this event or create your own.',color:'Green',global:false,repeat:'none',...extra});
  const task=(id,title,global=false)=>({id,type:'task',title,date:today,description:'',global,repeat:'none',done:{}});
  return {theme:'Spiketail',history:[],events:[event('preview:focus','Morning focus',today,'09:00','10:00'),event('preview:review','Project review',today,'14:00','15:30',{color:'Light blue',recurrence:makeRecurrence('weekly',today)}),event('preview:walk','An afternoon walk',tomorrow,'17:00','17:30',{color:'Lavender'})],tasks:[task('preview:daily','Outline a new idea'),task('preview:read','Read something inspiring'),task('preview:global','Plan a weekend adventure',true)]};
}
