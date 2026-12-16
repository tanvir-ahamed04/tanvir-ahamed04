import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const file = resolve('preview.html');
const port = Number(process.env.PORT || 4173);
createServer(async (_req, res) => {
  try { const html = await readFile(file); res.writeHead(200, { 'content-type':'text/html; charset=utf-8', 'cache-control':'no-store' }); res.end(html); }
  catch (error) { res.writeHead(500, {'content-type':'text/plain'}); res.end(error.message); }
}).listen(port, '0.0.0.0', () => console.log(`Profile preview running at http://localhost:${port}`));
