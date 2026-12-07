import React,{useState,useEffect,useRef} from 'react';

import {House,ArrowsOut,ArrowsOutCardinal,MagnifyingGlass,ArrowClockwise,PersonSimpleWalk,Ruler,Cube,Stack,PencilSimple,Angle,SlidersHorizontal,Crosshair,Flashlight,Trash,Gear,X} from '@phosphor-icons/react';

import {ContextMenu} from './ContextMenu';
import {SectionTools} from './SectionTools';
const main=[['home','Início',House],['fit','Ajustar',ArrowsOut],['pan','Pan',ArrowsOutCardinal],['zoom','Zoom',MagnifyingGlass],['orbit','Órbita',ArrowClockwise],['walk','Primeira pessoa',PersonSimpleWalk],['measure','Medir',Ruler],['section','Seção',Cube],['explode','Explodir',Stack],['mark','Marca de revisão',PencilSimple]];

const measures=[['area','Área',Ruler],['perimeter','Perímetro',Ruler],['level','Desnível',Ruler],['distance','Distância',Ruler],['angle','Ângulo',Angle],['calibrate','Calibrar',SlidersHorizontal],['coordinates','Coordenadas',Crosshair],['laser','Laser',Flashlight]];

const help={area:'Marque os vértices em ordem numa superfície plana e conclua o polígono.',perimeter:'Marque os vértices em ordem e conclua o polígono fechado.',level:'Clique em dois pontos para medir a diferença de altura.',orbit:'Arraste para orbitar · botão direito para mover · duplo clique define o centro de giro',pan:'Arraste para mover o modelo · roda para aproximar',zoom:'Arraste para cima/baixo ou use a roda · zoom na direção do cursor',walk:'Clique no modelo · W/A/S/D ou setas para andar · Q/E para descer/subir · arraste para olhar. Sem colisão.',distance:'Clique para medir · marcador laranja indica o ponto · arraste para orbitar · botão direito move · roda aproxima.',angle:'Clique em três pontos: início, vértice e fim. Arraste para orbitar; botão direito move.',coordinates:'Clique na superfície para consultar X, Y e Z do projeto.',calibrate:'Clique em dois pontos e informe a distância real em metros.',laser:'Clique numa face para medir até a superfície mais próxima na perpendicular.',mark:'Clique no ponto do modelo e escreva sua observação.'};

export function ViewerTools({engine,enabled,selected,data,onShowAll,onProperties}){

 const dock=useRef();useEffect(()=>{const el=dock.current;const observer=new ResizeObserver(()=>el.parentElement.style.setProperty('--tool-dock-height',`${el.offsetHeight}px`));observer.observe(el);return()=>observer.disconnect();},[]);
 const [mode,setMode]=useState('orbit'),[panel,setPanel]=useState(''),[measure,setMeasure]=useState('distance'),[settings,setSettings]=useState(false),[unit,setUnit]=useState('m'),[digits,setDigits]=useState(3),[edges,setEdges]=useState(true),[axis,setAxis]=useState('z'),[cut,setCut]=useState(.5),[cutOn,setCutOn]=useState(false),[exploded,setExploded]=useState(0),[real,setReal]=useState(''),[note,setNote]=useState(''),[message,setMessage]=useState('');

 useEffect(()=>{if(data.restoredAt){setMode('orbit');setPanel(data.sectionState?.enabled?'section':'');setExploded(0);setMessage('Vista restaurada.');}},[data.restoredAt]);
 useEffect(()=>{if(data.navigationMode)setMode(data.navigationMode);},[data.navigationMode]);
 useEffect(()=>{if(data.sectionOpened)setPanel('section');},[data.sectionOpened]);
 useEffect(()=>{if(data.toolsReset){setMode('orbit');setPanel('');setSettings(false);setExploded(0);setReal('');setNote('');setMessage('Navegação por órbita · ferramenta encerrada.');}},[data.toolsReset]);
 useEffect(()=>{const escape=e=>{if(e.key==='Escape'&&engine.current){e.preventDefault();engine.current.cancelTool();}};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[engine]);
 function navigation(value){setMode(value);engine.current?.setMode(value);setMessage('');}

 function activate(value){if(!engine.current)return;setSettings(false);if(value==='home'){engine.current.home();setMode('orbit');setPanel('');return;}if(value==='fit'){engine.current.fit();return;}if(value==='section'||value==='explode'){setPanel(panel===value?'':value);navigation('orbit');return;}if(value==='measure'){const open=panel!=='measure';setPanel(open?'measure':'');navigation(open?measure:'orbit');return;}setPanel(value==='mark'?'mark':'');navigation(value);}

 function chooseMeasure(value){setMeasure(value);navigation(value);}

 return <>{enabled&&data.contextMenu&&<ContextMenu key={`${data.contextMenu.x}:${data.contextMenu.y}`} menu={data.contextMenu} engine={engine} onShowAll={onShowAll} onProperties={onProperties}/>}<div className="view-corners"><button onClick={()=>engine.current?.view('front')} disabled={!enabled}>Frente</button><button onClick={()=>engine.current?.view('right')} disabled={!enabled}>Direita</button><button onClick={()=>engine.current?.view('top')} disabled={!enabled}>Topo</button></div><div className="selection-actions"><button disabled={!data.undoCount} onClick={()=>engine.current.undo()}>Desfazer vista</button><button disabled={!data.redoCount} onClick={()=>engine.current.redo()}>Refazer vista</button><button disabled={!selected} onClick={()=>engine.current.isolate()}>Isolar</button><button disabled={!selected} onClick={()=>engine.current.hide()}>Ocultar</button><button disabled={!enabled} onClick={onShowAll}>Mostrar todos</button></div>

 <div className="viewer-tool-dock" ref={dock}>

 {settings&&<div className="tool-options"><strong>Configurações de visualização e medidas</strong><label><input type="checkbox" checked={edges} onChange={e=>{setEdges(e.target.checked);engine.current.edges(e.target.checked);}}/>Contornos técnicos (ocultos durante o movimento)</label><label>Unidade<select value={unit} onChange={e=>{setUnit(e.target.value);engine.current.survey.settings(e.target.value,digits);}}><option value="m">Metros</option><option value="cm">Centímetros</option><option value="mm">Milímetros</option></select></label><label>Casas decimais<select value={digits} onChange={e=>{setDigits(+e.target.value);engine.current.survey.settings(unit,+e.target.value);}}>{[0,1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label><span>Calibração: {(data.calibration||1).toFixed(4)}×</span><button onClick={()=>engine.current.survey.resetCalibration()}>Restaurar escala de medição</button></div>}

 {panel==='measure'&&<><div className="measure-tools">{measures.map(([id,label,Icon])=><button key={id} aria-pressed={mode===id} onClick={()=>chooseMeasure(id)}><Icon size={20}/><span>{label}</span></button>)}<button onClick={()=>engine.current.survey.remove()} disabled={!data.count}><Trash size={20}/><span>Excluir</span></button><button aria-pressed={settings} onClick={()=>setSettings(!settings)}><Gear size={20}/><span>Configurações</span></button><button className="clear-tools" disabled={!data.count} onClick={()=>engine.current.survey.clear()}>Limpar</button></div>{['area','perimeter'].includes(mode)&&<button onClick={()=>engine.current.survey.finish()}>Concluir polígono</button>}{['area','perimeter','laser'].includes(mode)&&data.notice&&<p className="tool-hint">{data.notice}</p>}{mode==='calibrate'&&data.calibrateDistance>0&&<form className="tool-inline-form" onSubmit={e=>{e.preventDefault();engine.current.survey.calibrate(+real,data.calibrateDistance);setMessage('Escala de medição aplicada. A geometria não foi alterada.');}}><label>Distância real (m)<input type="number" step="any" min="0.000001" required value={real} onChange={e=>setReal(e.target.value)}/></label><button>Aplicar calibração</button></form>}</>}

 {panel==='section'&&<SectionTools key={JSON.stringify(data.sectionState)} engine={engine} state={data.sectionState}/>}

 {panel==='explode'&&<form className="tool-options" onSubmit={e=>{e.preventDefault();engine.current.explode(exploded);setMessage('Explosão aplicada. Medidas anteriores foram limpas.');}}><strong>Separação dos elementos</strong><label>Intensidade<input aria-label="Intensidade da explosão" type="range" min="0" max="1" step=".05" value={exploded} onChange={e=>setExploded(+e.target.value)}/></label><button>Aplicar explosão</button><button type="button" onClick={()=>{setExploded(0);engine.current.explode(0);}}>Reagrupar</button><small>Para medir o projeto, mantenha os elementos reagrupados.</small></form>}

 {panel==='mark'&&<form className="tool-options" onSubmit={e=>{e.preventDefault();if(engine.current.survey.mark(note)){setNote('');setMessage('Marca adicionada nesta sessão.');}else setMessage('Clique primeiro no ponto do modelo.');}}><label>Observação<textarea required maxLength={250} value={note} onChange={e=>setNote(e.target.value)} placeholder="Ex.: conferir encontro da viga"/></label><button>Adicionar marca</button><small>Marca pontual nesta sessão; não publica comentários para clientes.</small></form>}

 <div className="navigation-tools">{main.map(([id,label,Icon])=><button key={id} disabled={!enabled} aria-pressed={mode===id||panel===id} onClick={()=>activate(id)}><Icon size={22}/><span>{label}</span></button>)}</div>

 <div className="tool-hint" role="status">{message||help[mode]}{data.count>0&&<span> · {data.count} anotações nesta sessão</span>}</div>

 </div><span className="render-stats">{data.fps||0} fps · {data.drawCalls||0} chamadas de desenho</span></>;

}

