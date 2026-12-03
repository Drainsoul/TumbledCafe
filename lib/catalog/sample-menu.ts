import type { ProductFormValues } from "@/lib/validation/catalog";

type SampleProduct = Omit<ProductFormValues, "categoryId" | "imageKey" | "isAvailable" | "recipe"> & {
  /** Ingredients by inventory item name (see sample-inventory.ts), in base units per serving. */
  recipe: { item: string; qty: number }[];
};

const size = (larger = "20"): SampleProduct["optionGroups"][number] => ({
  name: "Size",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "12 oz", priceDelta: "0", isDefault: true },
    { name: "16 oz", priceDelta: larger, isDefault: false },
  ],
});

const milk: SampleProduct["optionGroups"][number] = {
  name: "Milk",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "Fresh milk", priceDelta: "0", isDefault: true },
    { name: "Oat milk", priceDelta: "30", isDefault: false },
  ],
};

const sweetness: SampleProduct["optionGroups"][number] = {
  name: "Sweetness",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "0%", priceDelta: "0", isDefault: false },
    { name: "50%", priceDelta: "0", isDefault: false },
    { name: "100%", priceDelta: "0", isDefault: true },
  ],
};

const temperature: SampleProduct["optionGroups"][number] = {
  name: "Temperature",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "Hot", priceDelta: "0", isDefault: true },
    { name: "Iced", priceDelta: "10", isDefault: false },
  ],
};

/** Demo menu added by `npm run db:seed` when the store has no categories yet. Photos are added in Admin. */
export const SAMPLE_MENU: { category: string; products: SampleProduct[] }[] = [
  {
    category: "Coffee",
    products: [
      { name: "Spanish Latte", price: "160", description: "Espresso, fresh milk and a touch of condensed milk.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 180 }, { item: "Condensed milk", qty: 20 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk, sweetness] },
      { name: "Sea Salt Caramel Latte", price: "175", description: "Caramel latte under a cap of lightly salted cream.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 180 }, { item: "Caramel syrup", qty: 20 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk] },
      { name: "Americano", price: "120", description: "A double shot of espresso, lengthened with water.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Cup", qty: 1 }], optionGroups: [size("15"), temperature] },
      { name: "Iced Mocha", price: "170", description: "Dark chocolate, espresso and cold milk over ice.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 150 }, { item: "Chocolate sauce", qty: 30 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk] },
    ],
  },
  {
    category: "Tea",
    products: [
      { name: "Matcha Latte", price: "170", description: "Stone-ground matcha whisked into fresh milk.", recipe: [{ item: "Matcha powder", qty: 5 }, { item: "Fresh milk", qty: 200 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk, temperature] },
      { name: "Calamansi Iced Tea", price: "120", description: "Black tea brewed strong, with calamansi and honey.", recipe: [{ item: "Black tea", qty: 4 }, { item: "Calamansi juice", qty: 40 }, { item: "Cup", qty: 1 }], optionGroups: [size("15"), sweetness] },
    ],
  },
  {
    category: "Pastries",
    products: [
      { name: "Ube Ensaymada", price: "95", description: "Soft brioche swirled with ube halaya, topped with cheese.", recipe: [{ item: "Ube ensaymada", qty: 1 }], optionGroups: [] },
      { name: "Ham & Cheese Croissant", price: "135", description: "Flaky butter croissant with smoked ham and melted cheese.", recipe: [{ item: "Croissant", qty: 1 }], optionGroups: [] },
      { name: "Banana Loaf", price: "90", description: "Brown-butter banana bread with toasted walnuts.", recipe: [{ item: "Banana loaf slice", qty: 1 }], optionGroups: [] },
    ],
  },
  {
    category: "Meals",
    products: [
      { name: "Chicken Pesto Sandwich", price: "245", description: "Grilled chicken, basil pesto and tomato on sourdough.", recipe: [{ item: "Sourdough bread", qty: 2 }], optionGroups: [] },
      {
        name: "Tapa Rice Bowl",
        price: "265",
        description: "Cured beef tapa, garlic rice and a fried egg.",
        recipe: [{ item: "Beef tapa", qty: 120 }, { item: "Rice", qty: 200 }, { item: "Egg", qty: 1 }],
        optionGroups: [
          {
            name: "Egg",
            minSelect: 1,
            maxSelect: 1,
            options: [
              { name: "Sunny side up", priceDelta: "0", isDefault: true },
              { name: "Scrambled", priceDelta: "0", isDefault: false },
            ],
          },
        ],
      },
    ],
  },
];

/**
 * A sample product as product-form input for `productInputSchema`. Its recipe is left out: recipes
 * name inventory items, so the seed links them once the inventory exists.
 */
export function sampleProductInput(product: SampleProduct, categoryId: string): ProductFormValues {
  const { recipe: _byItemName, ...fields } = product;
  void _byItemName;
  return { ...fields, categoryId, imageKey: null, isAvailable: true, recipe: [] };
}
