import { z } from "zod";

import {
  DESCRIPTION_MAX,
  NAME_MAX,
} from "@/features/collections/domain/collection-fields";
import { FAVORITE_COLLECTION_SORTS } from "@/features/collections/domain/favorite-sort";
import { storedText } from "@/lib/stored-text";

export const collectionIdSchema = z.cuid2("invalidCollectionId");

// The sort of favorite collections in the URL; anything else is the default.
export const favoriteCollectionSortSchema = z
  .enum(FAVORITE_COLLECTION_SORTS)
  .catch("newest");

// `refresh: false` is for a caller that leaves the page itself.
export const deleteCollectionOptionsSchema = z
  .object({ refresh: z.boolean().default(true) })
  .default({ refresh: true });

const collectionFieldsSchema = z.object({
  name: storedText().trim().min(1, "enterName").max(NAME_MAX, "nameTooLong"),
  description: storedText()
    .trim()
    .max(DESCRIPTION_MAX, "descriptionTooLong")
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional(),
});

export const createCollectionSchema = collectionFieldsSchema;
export const updateCollectionSchema = collectionFieldsSchema;

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;
export type UpdateCollectionInput = z.infer<typeof updateCollectionSchema>;
