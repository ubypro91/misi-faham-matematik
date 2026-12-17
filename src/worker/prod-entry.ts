// Entri production: aset klien dibundel ke dalam Worker (dijana oleh scripts/embed-assets.ts).
import files from './assets.gen.ts';
import { createHandler } from './index.ts';

export default createHandler(files);
