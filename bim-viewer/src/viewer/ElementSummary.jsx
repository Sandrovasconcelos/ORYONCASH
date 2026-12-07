import React from 'react';
import {summarizeElement} from './element-summary';
export function ElementSummary({selected,properties}){
 const summary=summarizeElement(selected,properties);
 return <section className="element-summary" aria-label="Resumo do elemento"><h3>{summary.title}</h3>{!summary.identified&&<p>Este arquivo não informa o nome ou a descrição da peça. Abra o IFC original para consultar os dados disponíveis.</p>}<dl>{summary.fields.map(field=><div key={field.label} title={`Origem: ${field.path}`}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl><small>Rotação centrada no elemento selecionado.</small></section>;
}
