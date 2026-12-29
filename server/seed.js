import 'dotenv/config';
import { initialize,change,close } from './store.js';
import { initialProducts } from './catalog.js';
await initialize();
await change(s=>{if(!s.products.length)s.products=initialProducts();});
await close();console.log('Catalog initialized.');
