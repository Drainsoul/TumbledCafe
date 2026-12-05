import { z } from "zod";
import { parsePesoToCents } from "@/lib/money";
import { recipeSchema } from "./inventory";

const PRICE_MESSAGE = "Enter a price like 160 or 160.50";
/** ₱100,000. Prices are stored as 32-bit integers (max about ₱21.4M); this keeps typos far from that limit. */
export const MAX_PRICE_CENTS = 10_000_000;
export const IMAGE_KEY_PATTERN = /^(products\/[0-9a-f-]{36}\.(jpg|png|webp|avif)|https:\/\/images\.unsplash\.com\/photo-[^\s]+)$/;

/** A peso amount typed by a person, converted to centavos. */
const pesoText = z.string().transform((value, ctx) => {
  const cents = parsePesoToCents(value);
  if (cents === null) {
    ctx.addIssue({ code: "custom", message: PRICE_MESSAGE });
    return z.NEVER;
  }
  if (cents > MAX_PRICE_CENTS) {
    ctx.addIssue({ code: "custom", message: "Prices must be ₱100,000 or less." });
    return z.NEVER;
  }
  return cents;
});

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a category name.").max(40, "Use 40 characters or fewer."),
  sortOrder: z.coerce.number().int("Use a whole number.").min(0, "Use 0 or more.").max(999, "Use 999 or less."),
});

const optionSchema = z.object({
  name: z.string().trim().min(1, "Name every option.").max(40, "Option names must be 40 characters or fewer."),
  priceDelta: pesoText,
  isDefault: z.boolean(),
});

const optionGroupSchema = z
  .object({
    name: z.string().trim().min(1, "Name every option group.").max(40, "Group names must be 40 characters or fewer."),
    minSelect: z.number().int().min(0).max(5),
    maxSelect: z.number().int().min(1).max(10),
    options: z.array(optionSchema).min(1, "Add at least one option to each group.").max(12, "Use 12 options or fewer per group."),
  })
  .superRefine((group, ctx) => {
    const label = group.name || "This group";
    if (group.minSelect > group.maxSelect) {
      ctx.addIssue({ code: "custom", message: `${label}: the minimum can't be more than the maximum.`, path: ["minSelect"] });
    }
    if (group.maxSelect > group.options.length) {
      ctx.addIssue({ code: "custom", message: `${label}: add more options, or allow fewer choices.`, path: ["maxSelect"] });
    }
    const names = group.options.map((o) => o.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) {
      ctx.addIssue({ code: "custom", message: `${label}: option names must be different.`, path: ["options"] });
    }
    if (group.maxSelect === 1 && group.options.filter((o) => o.isDefault).length > 1) {
      ctx.addIssue({ code: "custom", message: `${label}: only one option can be the default.`, path: ["options"] });
    }
  });

export const productInputSchema = z
  .object({
    categoryId: z.uuid("Choose a category."),
    name: z.string().trim().min(1, "Enter a product name.").max(80, "Use 80 characters or fewer."),
    description: z.string().trim().max(300, "Use 300 characters or fewer."),
    price: pesoText,
    isAvailable: z.boolean(),
    imageKey: z.string().regex(IMAGE_KEY_PATTERN, "Upload the photo again.").nullable(),
    optionGroups: z.array(optionGroupSchema).max(6, "Use 6 option groups or fewer."),
    /** Left out keeps the saved recipe; an empty list clears it. */
    recipe: recipeSchema.optional(),
  })
  .transform(({ price, optionGroups, ...rest }) => ({
    ...rest,
    priceCents: price,
    optionGroups: optionGroups.map(({ options, ...group }) => ({
      ...group,
      options: options.map(({ priceDelta, ...option }) => ({ ...option, priceDeltaCents: priceDelta })),
    })),
  }));

/** What the product form edits: prices as typed text. */
export type ProductFormValues = z.input<typeof productInputSchema>;
/** What the catalog service stores: prices in centavos. */
export type ProductInput = z.output<typeof productInputSchema>;
export type CategoryInput = z.output<typeof categoryInputSchema>;
