// Локальная мастерская: штатный сайт и обработчик, письма записываются на диск.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';

if (!process.argv[2]) throw new Error('Передайте путь к репозиторию msuvenirov4.0');
const site = await realpath(resolve(process.argv[2]));
const port = Number(process.env.WORKSHOP_PORT || 5181);
const origin = 'http://127.0.0.1:' + port;
const capture = await mkdtemp(join(await realpath(tmpdir()), 'workshop-mail-'));
const privateDir = join(capture, 'orders');
const fromSite = name => import(pathToFileURL(join(site, name)).href);
const { createOrderServer } = await fromSite('server/orders.mjs');
const { createOrderMailer } = await fromSite('server/order-mail.mjs');
let failNext = process.argv.includes('--fail-first');
const mailer = createOrderMailer({ ORDER_SENDMAIL_PATH: process.execPath, ORDER_MAIL_FROM: 'workshop@example.test' }, {
  spawnProcess(_path, _args, options) {
    if (failNext) {
      failNext = false;
      return spawn(process.execPath, ['-e', "process.stdin.resume();process.stdin.on('end',()=>process.exit(75))"], options);
    }
    const target = join(capture, randomUUID() + '.eml');
    return spawn(process.execPath, ['-e', "process.stdin.pipe(require('node:fs').createWriteStream(process.argv[1], {flags:'wx'}))", target], options);
  },
});
const service = await createOrderServer({ origin, dataDir: privateDir, retentionDays: 1, mailer });
service.listen(0, '127.0.0.1');
await once(service, 'listening');
process.env.PUBLIC_ORDER_INTAKE_ENABLED = 'true';
process.chdir(site);
const require = createRequire(join(site, 'package.json'));
const { dev } = await import(pathToFileURL(require.resolve('astro')).href);
try {
  const server = await dev({ root: site, devToolbar: { enabled: false }, server: { host: '127.0.0.1', port },
    vite: { server: { strictPort: true, proxy: { '/api/orders': 'http://127.0.0.1:' + service.address().port } } } });
  console.log('Футболки:', origin + '/pechat-na-futbolkah');
  console.log('Кружки:', origin + '/pechat-na-kruzhkah');
  console.log('Локальные письма:', capture);
  process.once('SIGINT', async () => { await server.stop(); service.close(); });
} catch (error) {
  service.close();
  throw error;
}
