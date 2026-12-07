import {potentialClashes} from './analysis';
self.onmessage=({data})=>{try{self.postMessage(potentialClashes(data.a,data.b,data.tolerance));}catch(e){self.postMessage({error:e.message});}};
