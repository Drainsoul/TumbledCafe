import type { ProductFormValues } from "@/lib/validation/catalog";

type SampleProduct = Omit<ProductFormValues, "categoryId" | "imageKey" | "isAvailable">;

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
      { name: "Spanish Latte", price: "160", description: "Espresso, fresh milk and a touch of condensed milk.", optionGroups: [size(), milk, sweetness] },
      { name: "Sea Salt Caramel Latte", price: "175", description: "Caramel latte under a cap of lightly salted cream.", optionGroups: [size(), milk] },
      { name: "Americano", price: "120", description: "A double shot of espresso, lengthened with water.", optionGroups: [size("15"), temperature] },
      { name: "Iced Mocha", price: "170", description: "Dark chocolate, espresso and cold milk over ice.", optionGroups: [size(), milk] },
    ],
  },
  {
    category: "Tea",
    products: [
      { name: "Matcha Latte", price: "170", description: "Stone-ground matcha whisked into fresh milk.", optionGroups: [size(), milk, temperature] },
      { name: "Calamansi Iced Tea", price: "120", description: "Black tea brewed strong, with calamansi and honey.", optionGroups: [size("15"), sweetness] },
    ],
  },
  {
    category: "Pastries",
    products: [
      { name: "Ube Ensaymada", price: "95", description: "Soft brioche swirled with ube halaya, topped with cheese.", optionGroups: [] },
      { name: "Ham & Cheese Croissant", price: "135", description: "Flaky butter croissant with smoked ham and melted cheese.", optionGroups: [] },
      { name: "Banana Loaf", price: "90", description: "Brown-butter banana bread with toasted walnuts.", optionGroups: [] },
    ],
  },
  {
    category: "Meals",
    products: [
      { name: "Chicken Pesto Sandwich", price: "245", description: "Grilled chicken, basil pesto and tomato on sourdough.", optionGroups: [] },
      {
        name: "Tapa Rice Bowl",
        price: "265",
        description: "Cured beef tapa, garlic rice and a fried egg.",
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
