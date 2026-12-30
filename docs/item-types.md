# Item types

What each item type is, how it looks and which `Item` fields it uses. Who owns the code is in [modules.md](modules.md) (`item-types`, `items`); why custom types work as they do is in [ADR 0031](adr/0031-custom-item-types.md).

## How types are stored

A type is a row in `ItemType` (`name`, `slug`, `icon`, `color`, `isSystem`, `userId`).

- **System types** are shared by every user: `isSystem = true`, `userId = null`. The seeds write them from `systemItemTypes` in `prisma/seed-data.ts`.
- **Custom types** belong to one Pro user: `isSystem = false` and a `userId`, at most 50 each. They are created, renamed and deleted in the settings (`services/custom-types.ts`); an import creates the ones it misses. A type that still has items cannot be deleted.

Fields:

- `slug` is the URL segment of the type's page (`/items/<slug>`). A system type's is its name plus "s"; a custom type's is made from its name once and a rename keeps it.
- `icon` is the name of a Lucide icon, one of `TYPE_ICON_NAMES`. `TypeIcon` maps it to the component and falls back to `File`.
- `color` is a hex value, for a custom type one of `TYPE_COLORS`. On an icon or a text it goes through `typeInk`, which keeps it readable in both themes ([ADR 0039](adr/0039-theme-choice.md)).

`typeLabel` gives the name to show: a system type in the words of the locale, a custom type as its owner wrote it.

## The types

| Type    | Icon (Lucide) | Color     | Content class | Purpose                                 | Fields it stores                  | Plan |
| ------- | ------------- | --------- | ------------- | --------------------------------------- | --------------------------------- | ---- |
| snippet | `Code`        | `#3b82f6` | text          | Reusable code                           | `content`, `language`             | Free |
| prompt  | `Sparkles`    | `#8b5cf6` | text          | AI prompts and workflows, Markdown      | `content`                         | Free |
| command | `Terminal`    | `#f97316` | text          | Shell and CLI commands                  | `content`, `language`             | Free |
| note    | `StickyNote`  | `#fde047` | text          | Notes, templates and docs, Markdown     | `content`                         | Free |
| file    | `File`        | `#6b7280` | file          | Documents, context files, templates     | `fileKey`, `fileName`, `fileSize` | Pro  |
| image   | `Image`       | `#ec4899` | file          | Images                                  | `fileKey`, `fileName`, `fileSize` | Pro  |
| link    | `Link`        | `#10b981` | URL           | Web pages                               | `url`                             | Free |
| custom  | its owner's   | its own   | text          | Whatever the user names, like a snippet | `content`, `language`             | Pro  |

The sidebar's order is `SYSTEM_TYPE_NAMES` (`item-types/domain/item-type.ts`), the create dialog's is `CREATABLE_TYPES` (`items/domain/item-fields.ts`). In both, the custom types follow by name.

## What depends on the type

The rules are in `items/domain/item-fields.ts`, keyed by the type's name. A custom type never has a system type's name, so a name that is not a system type's means a custom type.

| Question                                           | Function          |
| -------------------------------------------------- | ----------------- |
| Which fields the forms show and the service stores | `editableFields`  |
| `Item.contentType` (`TEXT`, `URL` or `FILE`)       | `contentTypeFor`  |
| How the type's page lists its items                | `typeListing`     |
| Whether the plan shows the type                    | `canUseType`      |
| Whether the plan lets the user add an item         | `canCreateOfType` |

- **Text:** snippets, commands and custom types open in the code editor, prompts and notes in the Markdown editor.
- **Files and images:** the browser uploads to Cloudflare R2; the sizes and formats are in `files/domain/file-rules.ts`. An image type lists as a gallery, a file type as rows, every other type as cards.
- **After Pro has ended:** files can still be downloaded and deleted (`/settings/locked-files`); custom types stay readable, with no new items and no rename ([ADR 0032](adr/0032-consumer-flow.md)).

Everything else (`title`, `description`, favorite, pin, tags, collections) is the same for every type. A collection mixes types and takes its accent color from the type it holds most of (`rankTypesByUsage`).

## Naming

The database name of a web page is `link`; the project overview says "URL", which here is only the content class of that type.
