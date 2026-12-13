# Edit sprites and export them for the web

The four editors become available once your project contains an SVG. Name, color, and stroke edits apply across the project. Choose **Apply** to use a draft or **Cancel** to discard it. If an error appears, correct the draft and choose **Apply** again. On a phone, scroll within an editor to reach more fields. **Apply**, **Cancel**, and any add buttons sit below the scrolling area.

## Change symbol names

Open **Name editor** and choose an **Action**. You can strip or add a prefix or suffix, or use **Replace** to change every occurrence of a literal string. Leave **Replace with** blank to remove the matched text. Choose **Add edit** to add another rule or **Remove** to drop a rule. Rules run from top to bottom.

Type a sample in **Test name** and check **Test result** before applying. When you choose **Apply**, SVG Spirit checks the resulting names for every sprite. Each name must be unique and contain only letters, numbers, dots, underscores, or hyphens. Spaces are invalid. The updated names in the sprite list are the symbol IDs to use in your page.

## Replace colors and stroke widths

In **Color editor** or **Stroke editor**, find the value you want to change under **Original** and enter the new value under **Replacement**. For colors, try `#2563eb`, `currentColor`, or `var(--accent, #2563eb)`. For stroke widths, try `2`, `2px`, or `var(--icon-stroke, 2)`.

Each row replaces matching source values across the project. Equivalent colors such as `white` and `#fff` can appear in separate rows. To undo a replacement, clear its **Replacement** field and choose **Apply**. An editor with no matching values shows an empty message and disables **Apply**. The stroke editor looks for stroke widths specified in the SVG, so add `stroke-width` to the source if you need to edit an icon that relies on the default width.

## Preview CSS custom properties

Open **Variable editor** and enter a distinct **Name** such as `--accent` and a **Value** such as `#2563eb`. Choose **Add variable** for another row or **Remove** to delete one. Names start with `--` followed by an ASCII letter or underscore, and can then contain ASCII letters, digits, underscores, or hyphens. Each named entry needs a value.

After you apply the variable, use `var(--accent, #2563eb)` as a color replacement. The variable editor supplies the value for the SVG Spirit preview. The exported SVG carries the `var(...)` reference, and your page's CSS supplies its value. The second argument is the fallback when the property is undefined.

## Use the exported sprite

Choose **Export SVG** to download `spritesheet.svg`. The file contains reusable symbols. Copy it alongside your HTML page and put the symbol name after `#` in a `<use>` reference. Opening the spritesheet directly can show a blank page because its symbols are drawn when referenced.

For example, an icon named `map-trail-pin` becomes `trail-pin` if you apply **Strip prefix** with `map-`. If you also replaced its paint with `var(--accent, #2563eb)`, give the consuming icon a different color by setting `--accent` in your CSS. Serve both files from the same site to try the example.

```html
<style>
  .trail-icon { --accent: #047857; }
</style>

<svg class="trail-icon" width="24" height="24" aria-hidden="true">
  <use href="spritesheet.svg#trail-pin"></use>
</svg>
Trailhead
```

## Prepare compatible source SVGs

- Export well-formed, static SVG with a `viewBox`, such as `0 0 24 24`. SVG Spirit can derive one from absolute dimensions like `width="24" height="24"`. Set a `viewBox` explicitly if your source uses percentage dimensions.
- Common shapes, groups, text, gradients, patterns, masks, clip paths, markers, and filters are supported. Keep any referenced definitions in the same SVG and give them unique IDs within that file. SVG Spirit updates local references as it combines the files. Embedded base64 PNG, JPEG, GIF, and WebP images are accepted.
- Use presentation attributes such as `fill` and `stroke`, inline styles, or simple embedded CSS selectors such as `path`, `.outline`, and `#badge`. If the importer flags a stylesheet rule, inline the relevant styles in your design tool. Convert text to paths if the artwork depends on a specific font.
- SVG Spirit keeps a limited set of static elements and attributes. It strips event attributes and link destinations. Files with elements such as scripts, SVG animation, or embedded HTML can be rejected, as can styles or assets that depend on another file. Export a static copy with local definitions or embedded images if the importer reports an unsupported feature.
