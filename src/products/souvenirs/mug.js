// Кружка белая 330 мл (Ø 82 × 95 мм), сублимация по кругу.
import { wrapSide, mugBody, mugPreview } from './_mug.js';

export default {
  id: 'mug',
  title: 'Кружка',
  category: 'souvenirs',
  colors: null, // белая
  defaultColor: null,
  sizes: null,
  // «Кружка с вашим дизайном», белая: 1–4 шт 650, 5–9 шт 450, 10–49 шт 350 ₽ (печать включена).
  // Дальше по прайсу: 50–199 шт 315 ₽, от 200 шт 250 ₽ — см. table.
  price: {
    tiers: [1, 5, 10], base: [650, 450, 350], print: 'included',
    table: { tiers: [1, 5, 10, 50, 200], base: [650, 450, 350, 315, 250] },
  },
  sides: [wrapSide({ body: '#ffffff', dark: false })],
  preview: mugPreview(() =>
    mugBody({ body: '#ffffff', handle: '#ffffff', inner: '#ffffff', dark: false })),
};
