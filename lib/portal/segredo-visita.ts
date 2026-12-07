import {randomBytes,createHash,scrypt as derive,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(derive);
export const segredo=()=>randomBytes(32).toString('base64url');
export const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
export async function senhaHash(senha:string){const salt=randomBytes(16).toString('hex');return salt+':'+(await scrypt(senha,salt,64) as Buffer).toString('hex');}
export async function senhaValida(senha:string,encoded:string){const [salt,key]=encoded.split(':');if(!salt||!key||key.length!==128)return false;const actual=await scrypt(senha,salt,64) as Buffer;return timingSafeEqual(actual,Buffer.from(key,'hex'));}
