import type { ProductFormValues } from "@/lib/validation/catalog";
import { slugify } from "./slug";

type SampleProduct = Omit<ProductFormValues, "categoryId" | "isAvailable" | "recipe"> & {
  /** Ingredients by inventory item name (see sample-inventory.ts), in base units per serving. */
  recipe: { item: string; qty: number }[];
};

const size = (larger = "20", grande = "40"): SampleProduct["optionGroups"][number] => ({
  name: "Size",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "12 oz", priceDelta: "0", isDefault: true },
    { name: "16 oz", priceDelta: larger, isDefault: false },
    { name: "22 oz", priceDelta: grande, isDefault: false },
  ],
});

const milk: SampleProduct["optionGroups"][number] = {
  name: "Milk",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "Fresh milk", priceDelta: "0", isDefault: true },
    { name: "Oat milk", priceDelta: "30", isDefault: false },
    { name: "Soy milk", priceDelta: "25", isDefault: false },
    { name: "Almond milk", priceDelta: "30", isDefault: false },
  ],
};

const sweetness: SampleProduct["optionGroups"][number] = {
  name: "Sweetness",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "0%", priceDelta: "0", isDefault: false },
    { name: "25%", priceDelta: "0", isDefault: false },
    { name: "50%", priceDelta: "0", isDefault: false },
    { name: "75%", priceDelta: "0", isDefault: false },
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

const iceLevel: SampleProduct["optionGroups"][number] = {
  name: "Ice level",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "Regular ice", priceDelta: "0", isDefault: true },
    { name: "Less ice", priceDelta: "0", isDefault: false },
    { name: "No ice", priceDelta: "0", isDefault: false },
  ],
};

const coffeeAddOns: SampleProduct["optionGroups"][number] = {
  name: "Add-ons",
  minSelect: 0,
  maxSelect: 4,
  options: [
    { name: "Extra espresso shot", priceDelta: "35", isDefault: false },
    { name: "Sea salt cream cap", priceDelta: "30", isDefault: false },
    { name: "Whipped cream", priceDelta: "25", isDefault: false },
    { name: "Caramel drizzle", priceDelta: "20", isDefault: false },
    { name: "Vanilla syrup", priceDelta: "20", isDefault: false },
    { name: "Hazelnut syrup", priceDelta: "20", isDefault: false },
  ],
};

const teaAddOns: SampleProduct["optionGroups"][number] = {
  name: "Add-ons",
  minSelect: 0,
  maxSelect: 4,
  options: [
    { name: "Extra matcha shot", priceDelta: "35", isDefault: false },
    { name: "Cheese foam", priceDelta: "30", isDefault: false },
    { name: "Brown sugar pearls", priceDelta: "25", isDefault: false },
    { name: "Nata de coco", priceDelta: "25", isDefault: false },
    { name: "Honey drizzle", priceDelta: "15", isDefault: false },
  ],
};

const pastryServing: SampleProduct["optionGroups"][number] = {
  name: "Serving",
  minSelect: 1,
  maxSelect: 1,
  options: [
    { name: "Warmed", priceDelta: "0", isDefault: true },
    { name: "Room temperature", priceDelta: "0", isDefault: false },
  ],
};

const pastryAddOns: SampleProduct["optionGroups"][number] = {
  name: "Add-ons",
  minSelect: 0,
  maxSelect: 3,
  options: [
    { name: "Whipped butter", priceDelta: "15", isDefault: false },
    { name: "Cream cheese dip", priceDelta: "25", isDefault: false },
    { name: "Berry compote", priceDelta: "25", isDefault: false },
    { name: "Caramel drizzle", priceDelta: "20", isDefault: false },
  ],
};

const sandwichAddOns: SampleProduct["optionGroups"][number] = {
  name: "Add-ons & sides",
  minSelect: 0,
  maxSelect: 4,
  options: [
    { name: "Extra cheese", priceDelta: "30", isDefault: false },
    { name: "Sliced avocado", priceDelta: "45", isDefault: false },
    { name: "Smoked bacon strips", priceDelta: "55", isDefault: false },
    { name: "Side house salad", priceDelta: "45", isDefault: false },
    { name: "Truffle fries", priceDelta: "75", isDefault: false },
  ],
};

const riceBowlAddOns: SampleProduct["optionGroups"][number] = {
  name: "Add-ons & sides",
  minSelect: 0,
  maxSelect: 4,
  options: [
    { name: "Extra fried egg", priceDelta: "25", isDefault: false },
    { name: "Extra garlic rice", priceDelta: "35", isDefault: false },
    { name: "Smoked bacon strips", priceDelta: "55", isDefault: false },
    { name: "Side house salad", priceDelta: "45", isDefault: false },
  ],
};

const pastaAddOns: SampleProduct["optionGroups"][number] = {
  name: "Add-ons & sides",
  minSelect: 0,
  maxSelect: 3,
  options: [
    { name: "Grilled chicken", priceDelta: "65", isDefault: false },
    { name: "Extra parmesan", priceDelta: "25", isDefault: false },
    { name: "Garlic sourdough toast", priceDelta: "35", isDefault: false },
    { name: "Truffle oil drizzle", priceDelta: "30", isDefault: false },
  ],
};

const photo = (id: string) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=800&h=600&crop=entropy&q=80`;

/** Demo menu added by `npm run db:seed` when the store has no categories yet. Photos can be replaced in Admin. */
export const SAMPLE_MENU: { category: string; products: SampleProduct[] }[] = [
  {
    category: "Coffee",
    products: [
      { name: "Spanish Latte", price: "160", imageKey: photo("1517701550927-30cf4ba1dba5"), description: "Espresso, fresh milk and a touch of condensed milk.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 180 }, { item: "Condensed milk", qty: 20 }, { item: "Cup", qty: 1 }], optionGroups: [size(), temperature, milk, sweetness, coffeeAddOns] },
      { name: "Sea Salt Caramel Latte", price: "175", imageKey: photo("1461023058943-07fcbe16d735"), description: "Caramel latte under a cap of lightly salted cream.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 180 }, { item: "Caramel syrup", qty: 20 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk, sweetness, iceLevel, coffeeAddOns] },
      { name: "Americano", price: "120", imageKey: photo("1514432324607-a09d9b4aefdd"), description: "A double shot of espresso, lengthened with water.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Cup", qty: 1 }], optionGroups: [size("15", "35"), temperature, sweetness, coffeeAddOns] },
      { name: "Iced Mocha", price: "170", imageKey: photo("1572490122747-3968b75cc699"), description: "Dark chocolate, espresso and cold milk over ice.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 150 }, { item: "Chocolate sauce", qty: 30 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk, sweetness, iceLevel, coffeeAddOns] },
      { name: "Dirty Matcha", price: "185", imageKey: photo("1536256263959-770b48d82b0a"), description: "Double espresso layered over stone-ground matcha and cold milk.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Matcha powder", qty: 5 }, { item: "Fresh milk", qty: 180 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk, sweetness, iceLevel, coffeeAddOns] },
      { name: "Caramel Macchiato", price: "175", imageKey: photo("1485808191679-5f86510681a2"), description: "Velvety milk marked with double espresso and house caramel drizzle.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 180 }, { item: "Caramel syrup", qty: 20 }, { item: "Cup", qty: 1 }], optionGroups: [size(), temperature, milk, sweetness, coffeeAddOns] },
      { name: "Flat White", price: "155", imageKey: photo("1577968897966-3d4325b36b61"), description: "Rich double ristretto folded into silky microfoam.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 150 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk, sweetness, coffeeAddOns] },
      { name: "Cold Brew", price: "150", imageKey: photo("1517701604599-bb29b565090c"), description: "Steeped 18 hours for a smooth, chocolatey low-acid finish.", recipe: [{ item: "Espresso beans", qty: 20 }, { item: "Cup", qty: 1 }], optionGroups: [size("15", "35"), sweetness, iceLevel, coffeeAddOns] },
      { name: "Hazelnut Latte", price: "170", imageKey: photo("1541167760496-1628856ab772"), description: "Roasted hazelnut syrup, double espresso and steamed milk.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 180 }, { item: "Cup", qty: 1 }], optionGroups: [size(), temperature, milk, sweetness, coffeeAddOns] },
      { name: "Cappuccino", price: "150", imageKey: photo("1534778101976-62847782c213"), description: "Equal parts espresso, steamed milk and thick velvety foam.", recipe: [{ item: "Espresso beans", qty: 18 }, { item: "Fresh milk", qty: 150 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk, sweetness, coffeeAddOns] },
    ],
  },
  {
    category: "Tea",
    products: [
      { name: "Matcha Latte", price: "170", imageKey: photo("1515823064-d6e0c04616a7"), description: "Stone-ground matcha whisked into fresh milk.", recipe: [{ item: "Matcha powder", qty: 5 }, { item: "Fresh milk", qty: 200 }, { item: "Cup", qty: 1 }], optionGroups: [size(), temperature, milk, sweetness, teaAddOns] },
      { name: "Strawberry Matcha", price: "185", imageKey: photo("1553530666-ba11a7da3888"), description: "House strawberry puree, cold milk and whisked ceremonial matcha.", recipe: [{ item: "Matcha powder", qty: 5 }, { item: "Fresh milk", qty: 180 }, { item: "Cup", qty: 1 }], optionGroups: [size(), milk, sweetness, iceLevel, teaAddOns] },
      { name: "Calamansi Iced Tea", price: "120", imageKey: photo("1556679343-c7306c1976bc"), description: "Black tea brewed strong, with calamansi and honey.", recipe: [{ item: "Black tea", qty: 4 }, { item: "Calamansi juice", qty: 40 }, { item: "Cup", qty: 1 }], optionGroups: [size("15", "35"), sweetness, iceLevel, teaAddOns] },
      { name: "Peach Iced Tea", price: "130", imageKey: photo("1499638673689-79a0b5115d87"), description: "Chilled black tea steeped with ripe orchard peach.", recipe: [{ item: "Black tea", qty: 4 }, { item: "Cup", qty: 1 }], optionGroups: [size("15", "35"), sweetness, iceLevel, teaAddOns] },
      { name: "Chai Latte", price: "160", imageKey: photo("1571934811356-5cc061b6821f"), description: "Spiced black tea with cinnamon, cardamom and steamed milk.", recipe: [{ item: "Black tea", qty: 4 }, { item: "Fresh milk", qty: 180 }, { item: "Cup", qty: 1 }], optionGroups: [size(), temperature, milk, sweetness, teaAddOns] },
      { name: "Hojicha Latte", price: "175", imageKey: photo("1563822249366-3efb23b8e0c9"), description: "Toasted Japanese green tea whisked into creamy milk.", recipe: [{ item: "Fresh milk", qty: 180 }, { item: "Cup", qty: 1 }], optionGroups: [size(), temperature, milk, sweetness, teaAddOns] },
      { name: "Honey Lemon Ginger Tea", price: "130", imageKey: photo("1576092768241-dec231879fc3"), description: "Soothing brewed tea with fresh ginger, lemon and wildflower honey.", recipe: [{ item: "Black tea", qty: 4 }, { item: "Cup", qty: 1 }], optionGroups: [size("15", "35"), temperature, sweetness, teaAddOns] },
    ],
  },
  {
    category: "Pastries",
    products: [
      { name: "Ube Ensaymada", price: "95", imageKey: photo("1558961363-fa8fdf82db35"), description: "Soft brioche swirled with ube halaya, topped with cheese.", recipe: [{ item: "Ube ensaymada", qty: 1 }], optionGroups: [pastryServing, pastryAddOns] },
      { name: "Ham & Cheese Croissant", price: "135", imageKey: photo("1555507036-ab1f4038808a"), description: "Flaky butter croissant with smoked ham and melted cheese.", recipe: [{ item: "Croissant", qty: 1 }], optionGroups: [pastryServing, sandwichAddOns] },
      { name: "Banana Loaf", price: "90", imageKey: photo("1606890737304-57a1ca8a5b62"), description: "Brown-butter banana bread with toasted walnuts.", recipe: [{ item: "Banana loaf slice", qty: 1 }], optionGroups: [pastryServing, pastryAddOns] },
      { name: "Cinnamon Roll", price: "125", imageKey: photo("1509365465985-25d11c17e812"), description: "Warm brioche spiral with brown-sugar cinnamon and cream cheese glaze.", recipe: [], optionGroups: [pastryServing, pastryAddOns] },
      { name: "Blueberry Muffin", price: "105", imageKey: photo("1607958996333-41aef7caefaa"), description: "Tender buttermilk muffin bursting with wild blueberries and streusel.", recipe: [], optionGroups: [pastryServing, pastryAddOns] },
      { name: "Pain au Chocolat", price: "130", imageKey: photo("1530610476181-d83430b64dcd"), description: "Flaky laminated pastry wrapped around dark chocolate batons.", recipe: [], optionGroups: [pastryServing, pastryAddOns] },
      { name: "Almond Croissant", price: "145", imageKey: photo("1586444248902-2f64eddc13df"), description: "Twice-baked butter croissant filled with toasted almond frangipane.", recipe: [], optionGroups: [pastryServing, pastryAddOns] },
      { name: "Chocolate Chip Cookie", price: "95", imageKey: photo("1499636136210-6f4ee915583e"), description: "Crisp edges, gooey dark chocolate chunks and flaky sea salt.", recipe: [], optionGroups: [pastryServing, pastryAddOns] },
    ],
  },
  {
    category: "Meals",
    products: [
      { name: "Chicken Pesto Sandwich", price: "245", imageKey: photo("1528735602780-2552fd46c7af"), description: "Grilled chicken, basil pesto and tomato on sourdough.", recipe: [{ item: "Sourdough bread", qty: 2 }], optionGroups: [sandwichAddOns] },
      {
        name: "Tapa Rice Bowl",
        price: "265",
        imageKey: photo("1546069901-ba9599a7e63c"),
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
              { name: "Over easy", priceDelta: "0", isDefault: false },
            ],
          },
          riceBowlAddOns,
        ],
      },
      {
        name: "Avocado Toast",
        price: "235",
        imageKey: photo("1541519227354-08fa5d50c44d"),
        description: "Smashed avocado, soft egg and chili flakes on toasted sourdough.",
        recipe: [{ item: "Sourdough bread", qty: 2 }, { item: "Egg", qty: 1 }],
        optionGroups: [
          {
            name: "Egg style",
            minSelect: 1,
            maxSelect: 1,
            options: [
              { name: "Poached", priceDelta: "0", isDefault: true },
              { name: "Sunny side up", priceDelta: "0", isDefault: false },
              { name: "Scrambled", priceDelta: "0", isDefault: false },
            ],
          },
          sandwichAddOns,
        ],
      },
      { name: "Truffle Mushroom Pasta", price: "280", imageKey: photo("1621996346565-e3dbc646d9a9"), description: "Creamy roasted mushroom pasta finished with truffle oil and parmesan.", recipe: [], optionGroups: [pastaAddOns] },
      { name: "Grilled Cheese & Tomato Soup", price: "255", imageKey: photo("1528736235302-52922df5c122"), description: "Melted cheddar and mozzarella on sourdough with roasted tomato bisque.", recipe: [{ item: "Sourdough bread", qty: 2 }], optionGroups: [sandwichAddOns] },
      { name: "Smoked Salmon Bagel", price: "275", imageKey: photo("1627308595229-7830a5c91f9f"), description: "Toasted sesame bagel with cream cheese, smoked salmon and capers.", recipe: [], optionGroups: [sandwichAddOns] },
      { name: "Eggs Benedict", price: "285", imageKey: photo("1608039829572-78524f79c4c7"), description: "Poached eggs, smoked ham and hollandaise on toasted brioche.", recipe: [{ item: "Egg", qty: 2 }], optionGroups: [sandwichAddOns] },
    ],
  },
];

/** Default demo photos by product slug, used as fallback when a seeded product has no uploaded photo yet. */
export const SAMPLE_PRODUCT_PHOTOS: ReadonlyMap<string, string> = new Map(
  SAMPLE_MENU.flatMap((section) =>
    section.products
      .filter((p): p is SampleProduct & { imageKey: string } => Boolean(p.imageKey))
      .map((p) => [slugify(p.name), p.imageKey] as const),
  ),
);

/**
 * A sample product as product-form input for `productInputSchema`. Its recipe is left out: recipes
 * name inventory items, so the seed links them once the inventory exists.
 */
export function sampleProductInput(product: SampleProduct, categoryId: string): ProductFormValues {
  const { recipe: _byItemName, ...fields } = product;
  void _byItemName;
  return { ...fields, categoryId, isAvailable: true, recipe: [] };
}
