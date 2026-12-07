export const visitor=new URLSearchParams(location.search).get('visita')==='1';
export const api=visitor?'/visita':'/portal';
