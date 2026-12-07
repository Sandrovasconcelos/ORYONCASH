// Baseline: Autodesk Viewer supported types, checked 2026-10-16.
export const autodeskExtensions = '3dm 3ds a asm axm brd catpart catproduct cgr collaboration dae ddx ddz dgk dgn dlv3 dmt dwf dwfx dwg dwt dxf emodel exp f3d fbrd fbx fsch g gbxml glb gltf iam idw ifc ige iges igs ipt iwm jt max model mpf msr neu nwc nwd obj osb par pmlprj pmlprjz prt psm psmodel rvt sab sat sch session skp sldasm sldprt smb smt ste step stl stla stlb stp stpz vpb vue wire x_b x_t xas xpr'.split(' ');
export const directExtensions = ['ifc','glb','gltf','fbx','obj','stl','stla','stlb','ply','pdf','png','jpg','jpeg','webp'];
export function extension(name) { return name.toLowerCase().split('.').pop(); }
export function support(name) {
  const ext = extension(name);
  if(ext==='oryon')return {ext,ready:true};
  if(directExtensions.includes(ext)) return {ext,ready:true};
  if(['dwg','nwf','nwd','nwc','rvt','skp'].includes(ext)) return {ext,ready:false,message:`O arquivo .${ext.toUpperCase()} pode ser armazenado e organizado na obra, mas ainda não abre diretamente neste visualizador. Exporte para IFC ou GLB e envie a versão convertida para montar o federado.`};
  return {ext,ready:false,message:'Ainda não há leitor integrado para este formato. Ele permanece na matriz de compatibilidade, sem promessa de abertura.'};
}
