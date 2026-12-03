/** Demo storeroom added by `npm run db:seed` when there are no inventory items yet. Amounts are in base units. */
export type SampleItem = { name: string; unit: "g" | "ml" | "pc"; openingQty: number; lowStockThreshold: number };

export const SAMPLE_INVENTORY: SampleItem[] = [
  { name: "Espresso beans", unit: "g", openingQty: 5000, lowStockThreshold: 1000 },
  { name: "Fresh milk", unit: "ml", openingQty: 10000, lowStockThreshold: 2000 },
  { name: "Oat milk", unit: "ml", openingQty: 3000, lowStockThreshold: 1000 },
  { name: "Condensed milk", unit: "ml", openingQty: 2000, lowStockThreshold: 400 },
  { name: "Caramel syrup", unit: "ml", openingQty: 1000, lowStockThreshold: 200 },
  { name: "Chocolate sauce", unit: "ml", openingQty: 1500, lowStockThreshold: 300 },
  { name: "Matcha powder", unit: "g", openingQty: 500, lowStockThreshold: 100 },
  { name: "Black tea", unit: "g", openingQty: 300, lowStockThreshold: 50 },
  { name: "Calamansi juice", unit: "ml", openingQty: 1000, lowStockThreshold: 200 },
  { name: "Ube ensaymada", unit: "pc", openingQty: 12, lowStockThreshold: 4 },
  { name: "Croissant", unit: "pc", openingQty: 10, lowStockThreshold: 3 },
  { name: "Banana loaf slice", unit: "pc", openingQty: 8, lowStockThreshold: 3 },
  { name: "Sourdough bread", unit: "pc", openingQty: 20, lowStockThreshold: 6 },
  { name: "Beef tapa", unit: "g", openingQty: 2000, lowStockThreshold: 500 },
  { name: "Rice", unit: "g", openingQty: 5000, lowStockThreshold: 1000 },
  { name: "Egg", unit: "pc", openingQty: 30, lowStockThreshold: 10 },
  { name: "Cup", unit: "pc", openingQty: 400, lowStockThreshold: 100 },
];
