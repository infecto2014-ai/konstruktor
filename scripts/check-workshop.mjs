// Сначала check-print.mjs, затем serve-workshop.mjs <сайт> --fail-first.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const capture = process.argv[2];
const origin = 'http://127.0.0.1:' + Number(process.env.WORKSHOP_PORT || 5181);
const output = resolve(process.argv[3] || 'output/playwright');
if (!capture) throw Error('Укажите каталог локальных писем из вывода serve-workshop.mjs.');
const before = new Set(await readdir(capture));
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  const context = await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const dialog = page.locator('dialog.order');
  const rows = () => page.evaluate(()=>JSON.parse(localStorage.getItem('msuvenirov:estimate:v1')||'[]'));
  const saved = async () => {
    try { await page.waitForFunction(()=>document.querySelector('.kz-saved')?.textContent==='Сохранено'); }
    catch (error) { throw Error(error.message+' '+page.url()+' '+(await page.locator('body').innerText()).slice(0,2000)+' '+errors.join(', ')); }
  };
  const add = async quantity => {
    await page.locator('.kz-done').click();
    await page.getByRole('spinbutton',{name:'Количество'}).fill(String(quantity));
    await page.getByRole('button',{name:'Сохранить в смету'}).click();
    try { await dialog.waitFor({state:'visible'}); }
    catch(error){throw Error(error.message+' '+await page.locator('body').innerText().then(x=>x.slice(-600)));}
  };
  const product = async (id, file, quantity) => {
    await page.goto(origin+(id==='tshirt'?'/pechat-na-futbolkah':'/pechat-na-kruzhkah'));
    const cookie = page.locator('[data-cookie-choice="off"]:visible');
    if(await cookie.count()) await cookie.click();
    await page.waitForFunction(()=>document.querySelector('astro-island:not([ssr]) a[href*="konstruktor?product="]'));
    if(id==='tshirt') {
      await page.locator('.tshirt-colors-basic').getByText('Чёрный').click();
      await page.waitForFunction(()=>document.querySelector('#tshirt-calc a[href*="color=black"]'));
    }
    await page.getByRole('link',{name:'Открыть в конструкторе',exact:true}).click();
    await page.waitForFunction(id=>document.querySelector('.kz')?.dataset.product===id,id);
    if(id==='tshirt') assert.match(page.url(),/color=black/);
    await page.locator('input[accept*="application/json"]').setInputFiles({ name:id+'.msuv.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file)) });
    await saved();
    await add(quantity);
  };
  const tshirt=JSON.parse(await readFile(join(output,'tshirt.msuv.json'),'utf8'));
  tshirt.color='black';
  tshirt.elements=tshirt.elements.filter(e=>['chest','back','sleeve-left'].includes(e.area));
  const mug=JSON.parse(await readFile(join(output,'mug.msuv.json'),'utf8'));
  await product('tshirt',tshirt,2);
  const [first]=await rows();
  assert.equal(first.design.placements.length,3);
  await product('mug',mug,50);
  const [shirt,cup]=await rows();
  assert.equal(shirt.id,first.id); assert.equal(cup.total,15750);
  await dialog.locator('summary').click();
  await dialog.getByRole('link',{name:/Редактировать макет.*Футболка/i}).click();
  await saved();
  const count = await page.locator('.kz-el').count();
  await page.locator('#konstruktor input[accept*="image/jpeg"]').setInputFiles({
    name:'Добавленный знак.png',mimeType:'image/png',buffer:Buffer.from(tshirt.assets.logo.src.split(',')[1],'base64'),
  });
  await page.waitForFunction(n => document.querySelectorAll('.kz-el').length > n,count);
  await saved();
  await add(5);
  await page.reload();
  await dialog.waitFor({state:'visible'});
  const updated=await rows();
  assert.deepEqual(updated.map(i=>i.id),[shirt.id,cup.id]);
  assert.equal(updated[0].qty,5); assert.equal(updated[1].total,15750);
  assert.notEqual(updated[0].design.key,shirt.design.key);
  assert.equal(updated[1].design.key,cup.design.key);
  const expected=await page.evaluate(async items=>{
    const db=await new Promise(resolve=>{const r=indexedDB.open('msuv-order-designs'); r.onsuccess=()=>resolve(r.result);});
    const data={};
    for(const item of items){
      const record=await new Promise(resolve=>{const r=db.transaction('files').objectStore('files').get(item.design.key);r.onsuccess=()=>resolve(r.result);});
      for(const f of record.files){
        const digest=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());
        data[f.name]=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      }
    }
    return data;
  },updated);
  await dialog.locator('label').filter({has:page.locator('input[value="email"]')}).click();
  await dialog.locator('[name=contact]').fill('maket@example.test');
  const agree=dialog.locator('[name=consent]');
  assert.equal(await agree.isChecked(),false);
  await agree.check();
  const send=dialog.getByRole('button',{name:/Отправить заявку/});
  const submit=async expectedStatus=>{
    const response=page.waitForResponse(r=>r.url()===origin+'/api/orders'&&r.request().method()==='POST');
    await send.click();
    const res=await response;const details=await res.text();
    assert.equal(res.status(),expectedStatus,details);
  };
  await submit(503);
  assert.equal((await readdir(capture)).filter(s=>s.endsWith('.eml')&&!before.has(s)).length,0);
  assert.deepEqual((await rows()).map(i=>i.id),[shirt.id,cup.id]);
  await submit(201);
  const received=(await readdir(capture)).filter(s=>s.endsWith('.eml')&&!before.has(s));
  assert.equal(received.length,1);
  const mail=await readFile(join(capture,received[0]),'utf8');
  const boundary=/boundary="([^"]+)"/.exec(mail)[1];
  const parts=mail.split('--'+boundary);
  const decode=p=>Buffer.from(p.slice(p.indexOf('\r\n\r\n')+4),'base64');
  const body=decode(parts[1]).toString('utf8');
  for(const required of ['maket@example.test','Футболка','Кружка','Балтика','Добавленный знак.png','300 dpi','200 × 85 мм','Ориентировочная стоимость']) assert.ok(body.includes(required),required);
  const id=/Заявка ([a-f\d-]+)/.exec(body)[1];
  const folders=(await readdir(join(capture,'orders'))).filter(x=>x.endsWith(id));
  assert.equal(folders.length,1);
  const record=JSON.parse(await readFile(join(capture,'orders',folders[0],'order.json'),'utf8'));
  assert.equal(record.estimateTotal,updated.reduce((sum,row)=>sum+row.total,0));
  assert.equal(record.attachments.length,4);
  for(const f of record.attachments){
    const part=parts.find(p=>p.includes('filename="'+f.storedAs+'"'));
    assert.ok(part);
    assert.equal(createHash('sha256').update(decode(part)).digest('hex'),expected[f.name]);
    assert.ok(body.includes(f.name));
  }
  await writeFile(join(output,'workshop.eml'),mail);
  await writeFile(join(output,'workshop-mail.txt'),body);
  console.log('Письмо:',record.contact,record.estimate.map(i=>[i.title,i.qty,i.total]),'Итого:',record.estimateTotal,'PNG:',record.attachments.length,'SHA-256 совпадают. Ответ транспорта 503, затем успех.');
  await product('tshirt',tshirt,1);
  const one=(await rows()).at(-1);
  const second=structuredClone(tshirt);
  second.elements=second.elements.filter(e=>e.area==='back');
  await product('tshirt',second,3);
  const two=(await rows()).at(-1);
  assert.notEqual(one.id,two.id); assert.notEqual(one.design.key,two.design.key);
  assert.equal(two.design.placements.length,1);
  assert.ok((await rows()).some(i=>i.id===one.id));
  // Обычная позиция калькулятора и крупный растр вместе с макетами редактора.
  await page.goto(origin+'/pechat-na-futbolkah');
  const calc=page.locator('#tshirt-calc');
  await calc.getByRole('button',{name:'Добавить принт'}).click();
  await calc.locator('.tc-order').click();
  await dialog.waitFor({state:'visible'});
  const mixed=await rows();
  assert.ok(mixed.some(i=>!i.design && i.calc));
  assert.equal(mixed.filter(i=>i.design).length,2);
  const big=await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');
    canvas.width=2048; canvas.height=2048;
    const g=canvas.getContext('2d'), rgba=g.createImageData(canvas.width,canvas.height);
    for(let i=0;i<rgba.data.length;i+=65536) crypto.getRandomValues(rgba.data.subarray(i,i+65536));
    g.putImageData(rgba,0,0);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    const input=document.querySelector('dialog.order input[type=file]'), transfer=new DataTransfer();
    transfer.items.add(new File([blob],'test-original.png',{type:'image/png'}));
    input.files=transfer.files; input.dispatchEvent(new Event('change',{bubbles:true}));
    return {size:blob.size,hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')};
  });
  assert.ok(big.size>15*1024**2 && big.size<20*1024**2);
  await dialog.locator('label').filter({has:page.locator('input[value="email"]')}).click();
  await dialog.locator('[name=contact]').fill('files@example.test');
  await agree.check(); await submit(201);
  const lastMail=(await readdir(capture)).find(s=>s.endsWith('.eml')&&!before.has(s)&&s!==received[0]);
  const message=await readFile(join(capture,lastMail),'utf8');
  assert.ok(!message.includes('multipart/mixed'));
  const info=decode(message).toString('utf8');
  assert.ok(info.includes('files@example.test') && info.includes('в письмо не вложены'));
  const folder=/Папка в ORDER_DATA_DIR: ([^\r\n]+)/.exec(info)[1];
  const largeOrder=JSON.parse(await readFile(join(capture,'orders',folder,'order.json'),'utf8'));
  const largeSrc=largeOrder.attachments.find(f=>f.name==='test-original.png');
  assert.equal(largeOrder.estimate.length,3);
  assert.equal(createHash('sha256').update(await readFile(join(capture,'orders',folder,largeSrc.storedAs))).digest('hex'),big.hash);
  for (const f of largeOrder.attachments) assert.equal((await readFile(join(capture,'orders',folder,f.storedAs))).length,f.size);
  console.log('Обычная позиция и две футболки: закрытая копия содержит',largeOrder.attachments.length,'файлов; крупный PNG сохранился побайтно.');
  assert.deepEqual(errors,[]);
  console.log('Две футболки одной модели сохранили собственные строки и файлы.');
} finally { await browser.close(); }
