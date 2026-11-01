// Каталог изделий конструктора. Файлы изделий подгружаются по требованию.
export const categories = [
  { id: 'apparel', title: 'Одежда' },
  { id: 'souvenirs', title: 'Сувениры' },
];

export const products = [
  { id: 'tshirt', category: 'apparel', title: 'Футболка', subtitle: 'короткий рукав', load: () => import('./apparel/tshirt.js') },
  { id: 'longsleeve', category: 'apparel', title: 'Лонгслив', subtitle: 'длинный рукав', load: () => import('./apparel/longsleeve.js') },
  { id: 'hoodie', category: 'apparel', title: 'Худи', subtitle: 'с капюшоном и карманом', load: () => import('./apparel/hoodie.js') },
  { id: 'sweatshirt', category: 'apparel', title: 'Свитшот', subtitle: 'с манжетами', load: () => import('./apparel/sweatshirt.js') },

  { id: 'mug', category: 'souvenirs', title: 'Кружка', subtitle: 'белая, 330 мл', load: () => import('./souvenirs/mug.js') },
  { id: 'mug-chameleon', category: 'souvenirs', title: 'Кружка-хамелеон', subtitle: 'проявляется от горячего', load: () => import('./souvenirs/mug-chameleon.js') },
  { id: 'shopper', category: 'souvenirs', title: 'Шоппер', subtitle: 'сумка 38×42 см', load: () => import('./souvenirs/shopper.js') },
  { id: 'pillow', category: 'souvenirs', title: 'Подушка', subtitle: '40×40 см', load: () => import('./souvenirs/pillow.js') },
  { id: 'magnet', category: 'souvenirs', title: 'Магнит', subtitle: 'акриловый, 105×70 мм', load: () => import('./souvenirs/magnet.js') },
  { id: 'keychain', category: 'souvenirs', title: 'Брелок', subtitle: 'акриловый, Ø 50 мм', load: () => import('./souvenirs/keychain.js') },
];

export async function loadProduct(id) {
  const p = products.find((x) => x.id === id);
  return p && (await p.load()).default;
}
