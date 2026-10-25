import { useEffect } from 'react';
export function useDialogFocus() {
  useEffect(()=>{
    let dialog=null,previous=null,lastOutside=document.activeElement;
    function remember(e){if(e.target instanceof HTMLElement && !e.target.closest('.backdrop'))lastOutside=e.target;}
    const focusable=()=>dialog ? [...dialog.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')].filter(e=>!e.disabled && e.getClientRects().length) : [];
    function sync(){const next=document.querySelector('.backdrop > .dialog');if(next===dialog)return;
      if(dialog){const target=previous?.isConnected ? previous : document.querySelector('.profile > button');target?.focus();}
      dialog=next;
      if(dialog){previous=lastOutside;focusable()[0]?.focus();}
    }
    function key(e){if(!dialog)return;
      if(e.key==='Escape'){e.preventDefault();dialog.querySelector('[aria-label="Close"]')?.click();}
      if(e.key==='Tab'){const elements=focusable();const first=elements[0],last=elements.at(-1);
        if(e.shiftKey && document.activeElement===first){e.preventDefault();last?.focus();}
        else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first?.focus();}
      }
    }
    const observer=new MutationObserver(sync);observer.observe(document.body,{childList:true,subtree:true});document.addEventListener('keydown',key);document.addEventListener('focusin',remember);sync();
    return()=>{observer.disconnect();document.removeEventListener('keydown',key);document.removeEventListener('focusin',remember);};
  },[]);
}
