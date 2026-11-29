import test from 'node:test';
import assert from 'node:assert/strict';
import { loadProduct } from '../src/products/index.js';
import { createDoc } from '../src/core/store.js';
import { estimate, estimatePayload } from '../src/order/order.js';

test('белая кружка и хамелеон на границах тиража', async () => {
  for (const [id, prices] of [['mug',[650,450,350,315,250]],['mug-chameleon',[1100,980,890,815,650]]]) {
    const p = await loadProduct(id), doc = createDoc(p);
    for (const [i, first] of [1,5,10,50,200].entries()) {
      assert.equal(estimate(doc,p,first).perItem,prices[i]);
      if (first>1) assert.equal(estimate(doc,p,first-1).perItem,prices[i-1]);
    }
    assert.equal(estimate(doc,p,300).perItem,prices[4]);
    assert.equal(estimate(doc,p,301),null);
  }
});

test('состав нанесений и скидка при нескольких принтах', async () => {
  const p = await loadProduct('tshirt'), doc = createDoc(p);
  const shape = (id,y) => ({id,type:'shape',kind:'rect',x:60,y,w:100,h:50,side:'front',area:'chest'});
  doc.elements = [shape('logo',80),shape('name',110)];
  for (const e of doc.elements) e.group = 'team';
  assert.equal(estimate(doc,p,5).total,(650+350)*5);
  delete doc.elements[0].group;
  assert.equal(estimate(doc,p,5).total,(650+350)*5);
  doc.elements[1].placement='second';
  assert.equal(estimate(doc,p,5).total,(650+350+245)*5);
  const { placements } = estimatePayload(doc,p,5);
  assert.equal(placements.length,1);
  assert.equal(placements[0].applications.length,2);
  doc.elements[1].hidden=true;
  assert.equal(estimate(doc,p,5).total,(650+350)*5);
  assert.equal(estimate(doc,p,51),null);
});

test('неподтверждённые варианты передаются мастеру', async () => {
  for (const [id, qty] of [['magnet',1],['keychain',100],['longsleeve',5],['sweatshirt',1],['pillow',101]]) {
    const p = await loadProduct(id);
    assert.equal(estimate(createDoc(p),p,qty),null);
  }
});
