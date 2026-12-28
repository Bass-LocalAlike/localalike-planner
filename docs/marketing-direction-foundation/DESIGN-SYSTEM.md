# Design system

Colours, fields and buttons come from `app/design-system.css`. `app/marketing-direction/studio/studio.css` adds only what the annual plan needs. All its class names start with `mdx-`.

## Colour

| Use | Light | Dark |
|---|---|---|
| Brand accent | `#F9644E` | `#F9644E` |
| Buttons and small text on colour | `#C54B39` through `--action-fill` | Same token |
| Secondary accent | `#087C64` | `#4FC3A6` |
| Page | White | Near black |

Bright salmon never carries small white text. No page background is green.

### Chart colours

| Order | Light | Dark |
|---|---|---|
| 1 | `#F9644E` | `#F9644E` |
| 2 | `#7D6BD0` | `#8F7BE0` |
| 3 | `#067D64` | `#1FA184` |
| 4 | `#B97A00` | `#C08A1E` |
| 5 | `#1F86C9` | `#3E92D4` |
| 6 | `#C2478B` | `#D05A9C` |

This order passed the colour-blind and contrast checks on both card surfaces. Keep the order when changing a colour, and check again. Chart meaning never depends on colour alone: labels, a legend and a table of numbers are available.

## Type and space

- Headings use Manrope with Prompt for Thai; text uses the application's font. Body text is 14 px, 13 px in compact view.
- The gap between components is 16 px, 10 px in compact view. Cards have a 14 px radius and no shadow. Buttons are pills.
- Motion is 150 to 250 ms and stops when the device asks for reduced motion.

## Layout

| Width of the workspace | Layout |
|---|---|
| 1,240 px and wider | Sections, canvas and settings |
| 760 to 1,239 px | Sections or settings beside the canvas; sections reappear while dragging |
| Under 760 px | Canvas only. Sections in a drawer, settings in a bottom sheet |

The canvas has 12 columns. Under 700 px components become half or full width, and under 520 px there is one column.

## Writing fields on the canvas

The shared form styles would draw a box around every editable heading. Add `data-plain` to the field, or an element around it, to leave it plain.
