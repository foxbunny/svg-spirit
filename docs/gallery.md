# Add and manage sprites

## Add SVGs

1. Choose **Add SVGs** in the toolbar or on the empty workspace.
2. In your device’s file picker, choose one or more individual `.svg` files.
3. Check the status above the gallery. It shows how many files were imported and lists any filenames that changed or files that could not be added. A failed file is skipped while the rest of the batch continues.

You can also drag one or more SVG files onto the empty workspace or the gallery. Other file types in the same drop are ignored.

Tile names start with the filename without its `.svg` extension. Spaces and other unsupported characters become hyphens, so `arrow left.svg` starts as `arrow-left`. If that name is already in use, the next copy gets a suffix such as `arrow-left-2` or `arrow-left-3`. Existing sprites are kept. If the project’s current name edits would still give the new sprite an invalid or duplicate name, the import message identifies the file and the problem.

## Select and remove sprites

- Each tile shows an icon preview and its current name. Tap or click anywhere on the tile to toggle its checkbox. With a keyboard, tab to the tile and press **Space**.
- The status above the gallery shows the total sprite count, or the selected count while you have a selection.
- **Select all** checks every sprite. **Clear selection** unchecks them. **Delete selected** immediately removes the checked sprites and clears the selection.

## Find the controls

On a wide screen, the controls sit to the left of the gallery. On a phone, they appear above it in two columns and scroll with the page. The gallery fits as many tiles across as the screen allows.

Choose **Hide labels** for an icon-only toolbar. To restore text, choose **Show labels** using the same double-chevron button. The preference is remembered in the same browser when local storage is available.
