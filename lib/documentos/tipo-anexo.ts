// O storage pode servir documentos do WhatsApp como application/octet-stream.
// Verificar os bytes evita tanto rejeitar um PDF válido quanto exibir HTML/SVG como anexo.
export async function tipoAnexo(blob: Blob): Promise<string | null> {
  const bytes = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
  const cab = String.fromCharCode(...bytes);
  if (/^[\x00\t\r\n ]*%PDF-\d\.\d/.test(cab)) return "application/pdf";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (cab.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (cab.startsWith("GIF87a") || cab.startsWith("GIF89a")) return "image/gif";
  if (cab.startsWith("RIFF") && cab.slice(8, 12) === "WEBP") return "image/webp";
  return null;
}
