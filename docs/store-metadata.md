# Store metadata — single source of truth (localized)

The app ships under a **localized display name** per store/locale. This file is the source of truth; the
store consoles (App Store Connect / Play Console) and the native wrappers reference these.

## Localized display name
| Locale | App / store name |
|--------|------------------|
| en-US  | **Bunny's Math Quest** |
| da-DK  | **Bunnys Matematik Eventyr** |
| de-DE  | **Bunnys Mathe-Abenteuer** _(confirm with Torben)_ |

## Where each name is used
- **Store listing title** — set per-locale in App Store Connect (Localizations) and Play Console (Store
  listings → add language). Each locale gets its own title from the table above.
- **Native app label** (the name under the home-screen icon):
  - **Android (TWA):** `app/src/main/res/values/strings.xml` = en default; `values-da/strings.xml` =
    "Bunnys Matematik Eventyr"; `values-de/strings.xml` = "Bunnys Mathe-Abenteuer".
  - **iOS (Capacitor):** `CFBundleDisplayName` per `.lproj` (`en.lproj`, `da.lproj`, `de.lproj`)
    InfoPlist.strings.
- **PWA manifest** (`manifest.webmanifest`): **one** value only — keep `name` = "Bunny's Math Quest",
  `short_name` = "Bunny Math" (web manifests don't support per-locale names natively). The localized
  names live in the native wrappers + store consoles above.
- **In-game title** (optional): if we want the menu/brand to also read the localized name, drive it from
  the dicts per language. Currently out of scope unless Torben asks.

## To fill before submission (per locale: da / en / de)
- **Subtitle / short description** (Play "short description" ≤80 chars; Apple "subtitle" ≤30 chars): _TBD_
- **Full description:** _TBD_
- **Keywords** (Apple) / tags: _TBD_
- **Support URL / email:** `<SUPPORT_EMAIL>` (Torben to set)
- **Privacy policy URL:** `https://bunny.tbjensen.dk/privacy.html`
- **Price tier:** paid, ~19–29 DKK (Torben to confirm)
- **Age rating:** kids' math game (IARC + Apple) — no ads, no IAP, no data collected.

> Entity: **Bluestar I/S, CVR 44435179**, Denmark. Studio brand: **Bluestar Games**.
