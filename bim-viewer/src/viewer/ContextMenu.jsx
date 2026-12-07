import {defaultSection} from './view-state';
import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
export function ContextMenu({menu,engine,onProperties,onShowAll}){
 const ref=useRef();const [cut,setCut]=useState(false),[position,setPosition]=useState({left:menu.x,top:menu.y});
 const close=()=>engine.current?.dismissContext();
 useLayoutEffect(()=>{const box=ref.current.getBoundingClientRect();setPosition({left:Math.max(8,Math.min(menu.x,window.innerWidth-box.width-8)),top:Math.max(8,Math.min(menu.y,window.innerHeight-box.height-8))});},[menu,cut]);
 useEffect(()=>{ref.current?.querySelector('button:not(:disabled)')?.focus();const outside=e=>{if(!ref.current?.contains(e.target))close();};const dismiss=()=>close();window.addEventListener('pointerdown',outside);window.addEventListener('resize',dismiss);window.addEventListener('blur',dismiss);return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('resize',dismiss);window.removeEventListener('blur',dismiss);};},[]);
 const run=fn=>{fn();close();};
 const action=(label,fn,needs=true)=><button role="menuitem" disabled={needs&&!menu.hasSelection} onClick={()=>run(fn)}>{label}</button>;
 return <div ref={ref} role="menu" aria-label="Ações do modelo" className="model-context-menu" style={position} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close();}if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const buttons=[...ref.current.querySelectorAll('button:not(:disabled)')];const i=buttons.indexOf(document.activeElement);buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}}}>
 {action('Mostrar propriedades',()=>onProperties?.())}
 {action('Isolar',()=>engine.current.isolate())}
 {action('Ocultar selecionado',()=>engine.current.hide())}
 {action('Mostrar todos os objetos',onShowAll,false)}
 <div className="context-divider"/>
 {action('Foco',()=>engine.current.focusSelected())}
 {action('Giro',()=>engine.current.pivotSelected())}
 {action('Apagar seleção',()=>engine.current.select(null))}
 <button role="menuitem" aria-haspopup="menu" aria-expanded={cut} onClick={()=>setCut(!cut)}>Corte <span>▸</span></button>
 {cut&&<div role="menu" aria-label="Corte" className="context-cut">
 {action('Caixa de corte',()=>engine.current.cutSelected('box'),false)}
 {action('Plano de corte',()=>engine.current.cutSelected('plane'),false)}
 {action('Remover corte',()=>engine.current.applySection(defaultSection()),false)}
 </div>}
 </div>;
}
