# MediSlot — Design System & Frosted Glass Specification (`DESIGN_SYSTEM.md`)

## 1. Brand Personality

MediSlot projects warmth, clinical trust, and calm clarity: **Premium, Trustworthy, Warm, Modern, Reassuring, and Professional**.

---

## 2. Official Color Tokens

### Light Mode (Warm Ivory & Butter)

| Token          | Hex       | Role                                                        |
| :------------- | :-------- | :---------------------------------------------------------- |
| Pale Butter    | `#FFF6D9` | Translucent card & soft container tint                      |
| Butter Yellow  | `#F8E7A2` | Secondary highlights, active pill accents, warm radial aura |
| Soft Peach     | `#F5C5A9` | Warm rim borders, subtle gradient accents                   |
| Apricot Orange | `#EDA477` | Primary interactive accent & focus highlights               |
| Warm Ivory     | `#FFFAF0` | Base canvas background & elevated frosted surfaces          |
| Warm Espresso  | `#594638` | Primary typography, high-contrast headings, dark brand mark |

### Dark Mode (Deep Cocoa & Espresso)

| Token                 | Hex                   | Role                                           |
| :-------------------- | :-------------------- | :--------------------------------------------- |
| Cocoa Void            | `#16100C`             | Base dark canvas                               |
| Cocoa Base            | `#1E1510`             | Navigation frosted backdrop                    |
| Espresso Surface      | `#2A1E17`             | Translucent card surface                       |
| Espresso Elevated     | `#36271E`             | Dialogs, popovers, and elevated sheets         |
| Ivory Text            | `#FFF8EC`             | High-contrast primary text                     |
| Muted Cream           | `#D7C4B4`             | Secondary labels & metadata                    |
| Amber / Peach Accents | `#F8E7A2` / `#EDA477` | Active indicators, highlights, primary actions |

---

## 3. Global Frosted Glass UI System

All interactive and structural surfaces across MediSlot use a layered **Frosted Glass** visual hierarchy:

- **Navigation, Headers, Sidebars & Bottom Navigation (`.ms-glass-nav`):** `20px–22px` backdrop blur, `72%–76%` opacity, delicate apricot/amber rim border, top specular edge reflection.
- **Cards & Dashboard Tiles (`.ms-glass-card`):** `16px–18px` backdrop blur, `56%–64%` opacity, inner top highlight (`inset 0 1px 0`), soft warm ambient shadow.
- **Dialogs, Modals & Overlays (`.ms-glass-elevated`):** `28px` backdrop blur, higher opacity (`86%–88%`) to preserve legibility over busy underlying content.
- **Buttons, Pills, Forms & Tables:** Differentiated opacity, rim-light intensity, and elevation so components do not look like identical transparent rectangles.
- **Accessibility First:** Text over translucent surfaces must maintain WCAG AA contrast (`#594638` on light ivory/butter, `#FFF8EC` on deep cocoa).

---

## 4. Iconography Standards

- **Grid:** `24x24px` canonical artboard.
- **Readable Scale:** `16px` to `48px` (typically `16px`, `20px`, `24px`, `32px`, `40px`, `48px`).
- **Format:** Scalable SVG with consistent stroke weight (`1.75px` default).
- **Supported States:** `default`, `active`, `selected`, `disabled`, `hover`, `pressed`, and `notification`.

Token implementations live in `packages/design-system/src/tokens.ts`, `tokens.css`, and `frosted-glass.css`.
