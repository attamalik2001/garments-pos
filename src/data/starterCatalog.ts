import { GarmentCategory } from '../types';

export interface StarterGarmentTemplate {
  sku: string;
  name: string;
  category: GarmentCategory;
  color: string;
  price: number;
  cost: number;
  imageUrl: string;
  lowStockThreshold: number;
  sizes: string[];
  sizeStock: Record<string, number>;
}

export const STARTER_GARMENTS: StarterGarmentTemplate[] = [
  {
    sku: 'OUT-101',
    name: 'Heavyweight Twill Chore Jacket',
    category: 'Outerwear',
    color: 'Olive Moss',
    price: 128.0,
    cost: 52.0,
    imageUrl: '/src/assets/images/garment_chore_jacket_1796060148446.jpg',
    lowStockThreshold: 5,
    sizes: ['S', 'M', 'L', 'XL'],
    sizeStock: { S: 4, M: 7, L: 5, XL: 3 },
  },
  {
    sku: 'TOP-204',
    name: 'Organic Cotton Oxford Shirt',
    category: 'Tops',
    color: 'Crisp White',
    price: 74.0,
    cost: 28.0,
    imageUrl: '/src/assets/images/garment_oxford_shirt_1796060148676.jpg',
    lowStockThreshold: 6,
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    sizeStock: { XS: 3, S: 6, M: 9, L: 7, XL: 4 },
  },
  {
    sku: 'BTM-309',
    name: 'Raw Selvedge Straight Denim',
    category: 'Bottoms',
    color: 'Deep Indigo',
    price: 145.0,
    cost: 58.0,
    imageUrl: '/src/assets/images/garment_selvedge_denim_1796060148523.jpg',
    lowStockThreshold: 5,
    sizes: ['28', '30', '32', '34', '36'],
    sizeStock: { '28': 2, '30': 5, '32': 6, '34': 4, '36': 2 },
  },
  {
    sku: 'TOP-218',
    name: 'Fine-Knit Merino Crewneck',
    category: 'Tops',
    color: 'Heather Charcoal',
    price: 96.0,
    cost: 38.0,
    imageUrl: '/src/assets/images/garment_merino_sweater_1796060150729.jpg',
    lowStockThreshold: 5,
    sizes: ['S', 'M', 'L', 'XL'],
    sizeStock: { S: 3, M: 5, L: 2, XL: 1 },
  },
  {
    sku: 'DRS-402',
    name: 'Belted Midi Linen Dress',
    category: 'Dresses',
    color: 'Slate Blue',
    price: 118.0,
    cost: 44.0,
    imageUrl: '/src/assets/images/garment_linen_dress_1796060150360.jpg',
    lowStockThreshold: 4,
    sizes: ['XS', 'S', 'M', 'L'],
    sizeStock: { XS: 2, S: 5, M: 4, L: 3 },
  },
  {
    sku: 'ACC-501',
    name: 'Structured Canvas Market Tote',
    category: 'Accessories',
    color: 'Natural Ecru',
    price: 64.0,
    cost: 22.0,
    imageUrl: '/src/assets/images/garment_canvas_tote_1796060152669.jpg',
    lowStockThreshold: 4,
    sizes: ['OS'],
    sizeStock: { OS: 12 },
  },
  {
    sku: 'TOP-225',
    name: 'Heavy Jersey Pocket Tee',
    category: 'Tops',
    color: 'Washed Ink',
    price: 38.0,
    cost: 12.0,
    imageUrl: '',
    lowStockThreshold: 8,
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    sizeStock: { XS: 5, S: 8, M: 11, L: 8, XL: 4 },
  },
  {
    sku: 'BTM-315',
    name: 'Pleated Cotton Twill Chinos',
    category: 'Bottoms',
    color: 'Warm Stone',
    price: 88.0,
    cost: 34.0,
    imageUrl: '',
    lowStockThreshold: 5,
    sizes: ['28', '30', '32', '34', '36'],
    sizeStock: { '28': 1, '30': 2, '32': 1, '34': 0, '36': 0 },
  },
  {
    sku: 'OUT-114',
    name: 'Quilted Liner Overshirt',
    category: 'Outerwear',
    color: 'Midnight Navy',
    price: 112.0,
    cost: 46.0,
    imageUrl: '',
    lowStockThreshold: 4,
    sizes: ['S', 'M', 'L', 'XL'],
    sizeStock: { S: 2, M: 4, L: 3, XL: 2 },
  },
  {
    sku: 'ACC-508',
    name: 'Ribbed Lambswool Watch Cap',
    category: 'Accessories',
    color: 'Oatmeal',
    price: 34.0,
    cost: 11.0,
    imageUrl: '',
    lowStockThreshold: 5,
    sizes: ['OS'],
    sizeStock: { OS: 9 },
  },
];
