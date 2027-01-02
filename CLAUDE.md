# younasser (formerly buro./pencil) — Complete Project Context

## What this is
A complete commerce platform for **younasser** — a library, stationery, and school supply shop in Marrakech, Morocco.
Three interfaces: **POS** (in-store), **Storefront** (customer-facing website), and **Admin analytics** (built into POS for admin role).
Currency: **DH** (Moroccan Dirham). Interface language: **French**.

> IMPORTANT: The brand name is **younasser**. Tagline: "Tout pour l'école et le bureau". Legal name: "Librairie Younasser SARL". GitHub repo and Firebase project remain named "buro" — only the visible brand name changes.

> Email: **contact@younasser.ma** (site footer, factures).

> WhatsApp Business number: **07 06 44 75 25** (international: `+212706447525`). Used for all storefront WhatsApp contact links (`src/lib/contact.js` → `WHATSAPP_NUMBER`) and the ticket/receipt footer.

---

## Tech Stack
- **Frontend:** React + Vite
- **Styling:** Tailwind CSS v4 (uses `@theme` in `src/index.css`, NOT `tailwind.config.js`)
- **Backend:** Firebase (Firestore, Auth, Storage)
- **Hosting:** GitHub Pages with custom domain `younasser.ma` (base path `/`)
- **Routing:** BrowserRouter: addresses have no `#` (`younasser.ma/packs`)

---

## Design System

### Brand
- Logo: **younasser** — bold lowercase
- Tagline: "Tout pour l'école et le bureau"
- Legal footer: "younasser — Librairie Younasser SARL — Marrakech"

### POS Theme (Dark)
- Background: dark navy/charcoal (#0f1117 area)
- Sidebar: dark navy with icon navigation
- Content area: white/light cards on dark background
- Active nav item: yellow/gold highlight
- Primary action buttons: yellow/gold (#F5A623)
- Secondary actions: outlined/light
- Danger: red for delete icons
- Stock badges: green circles with count number
- Cart items show: row number, barcode, product thumbnail, name, stock badge, quantity controls, unit price, line total, delete button
- Right panel: sale summary card with subtotal, remise, TVA, TOTAL TTC in a dark card, montant reçu, reste à payer, à rendre
- Actions section: Ticket, Facture, Sauvegarder, Suspendre buttons in grid
- Large yellow "Encaisser (F5)" button at bottom
- Bottom left: clock + date display, user avatar with initials
- Sidebar icons: hamburger menu, cart (active), calendar, gift/pack, store, clients, settings

### POS Layout
- LEFT: Thin icon sidebar (~60px)
- TOP BAR: Client dropdown + barcode search bar
- CENTER: Product cart table (white background)
- RIGHT: Sale summary panel (~300px)
- BOTTOM: Article count + "Vider la liste" button

### Storefront Theme
- White ground, blue `#0D47A1` top bar (logo, search, cart), yellow `#FFC107` for the main action, ink `#14213D`, tiles `#EAF2FD`. Same family as the back office. Tokens in `@theme` (`text-blue`, `bg-blue-light`, `border-bord`...).
- Computer: the main categories stay in a menu under the top bar, no side boxes. Phone: bottom tabs Accueil, Catégories, Manuels, Ma liste (`/packs`), Profil.

### Typography
- Font: Nunito, bundled with the app (`@fontsource-variable/nunito`), so it works without internet

### Colors Reference
```
POS Dark Theme:
  --surface-0: #0f1117 (background)
  --surface-1: #181c27 (sidebar, panels)
  --surface-2: #1e2333 (inputs, cards)
  --surface-3: #252b3b (hover states)
  --border: #2a3148
  --accent-gold: #F5A623 (primary actions, active states)
  --text-primary: #e8ecf4
  --text-secondary: #8b92a8
  --text-muted: #5a6175
  --success: #38d9a9
  --warning: #f7c948
  --danger: #f55f5f
```

---

## Roles & Permissions

A login has no rights until `/users/{uid}` holds a role. Rules are in `firestore.rules`; the app mirrors them (`useAuth` → `isAdmin`, `isManager`, `isStaff`).

| Feature | admin (owner, Hamza) | manager (coworker) | cashier (rush helpers) |
|---|---|---|---|
| Sell, sales on hold | ✅ | ✅ | ✅ |
| Add / edit products | ✅ | ✅ | ❌ |
| Clients, online orders | ✅ | ✅ | ❌ (can pick or add a client in the POS) |
| Buy prices, margins, analytics, dashboard | ✅ | ❌ | ❌ |
| Packs, supplier orders, backup | ✅ | ❌ | ❌ |
| Delete, refund | ✅ | ❌ | ❌ |

**Buy prices never go on `/products` or its variants**, which are public. They live in `/productCosts/{productId}` (`basePriceCost`, `variants{variantId: cost}`, `listPrice` and `discount` = the supplier's price and his % as on his invoice), admin only. Read them with `getCost()` from `useProducts`. Don't save them on sales or drafts either.

---

## Firebase Collections

### `/products/{productId}`
Core product. Fields: name, slug, barcode, sku, description, shortDescription, mainImage, gallery[], categoryId, categoryPath[], subcategory, tags[], brand, type (standard|manuel|pack), isManuel, isPack, manuelInfo{level,grade,subject,edition,year}, basePriceSell, basePriceWholesale, promo{enabled,promoPrice,startDate,endDate}, variantPricingEnabled, hasVariants, variantTypes[], variantOptions{}, totalStock, lowStockThreshold, status, isVisible, isOutOfStock, isFeatured, badge, relatedProductIds[], frequentlyBoughtWith[], createdAt, updatedAt

### `/products/{productId}/variants/{variantId}`
Per-variant data. Fields: options{}, label, image, priceSell, stock, minStock, barcode, sku, isActive

### `/categories/{categoryId}`
Fields: name, slug, icon, image, parentId (null=top), order, isVisible, productCount

### `/clients/{clientId}`
Fields: name, phone, ice, type (retail|business), email, address, totalSpent, totalOrders, lastPurchaseAt, creditBalance, debtBalance, notes, tags[], createdAt

### `/sales/{saleId}`
POS transactions. Fields: saleNumber, clientId, clientName, clientPhone, clientICE, subtotal, discountAmount, discountPercent, total, paymentMethod, amountReceived, change, status, source (pos), createdAt

### `/sales/{saleId}/saleItems/{itemId}`
Fields: productId, variantId, name, variantLabel, barcode, quantity, unitPrice, discountPercent, totalPrice

### `/orders/{orderId}`
Online orders (same structure as sales but with delivery info, status flow)

### `/schools/{schoolId}` and `/schools/{schoolId}/schoolLists/{listId}`
School supply lists with items linked to products

### `/packs/{packId}` and `/packs/{packId}/packItems/{itemId}`
Curated bundles with removable items

### `/manuels/{manuelId}`
Index for fast filtering of manual products

### `/users/{userId}`
Auth users with role field

### `/settings/general`
Store config: name, currency, delivery settings, WhatsApp number, school year

---

## Routing

The storefront is the public default at the root; POS/admin lives under `/admin` and requires authentication.

| Route | Page |
|---|---|
| `/` | Storefront Home |
| `/categories` | Storefront Categories |
| `/categories/:slug` | Storefront Category detail |
| `/produit/:id` | Storefront Product detail |
| `/recherche?q=` | Storefront search results |
| `/promotions` | Storefront promotions of today |
| `/manuels` | Storefront Manuels scolaires (`?niveau=Primaire&classe=&matiere=`) |
| `/examens` | Storefront books to revise for an exam (`?classe=1BAC&matiere=&collection=&semestre=`) |
| `/coran` | Storefront Corans: reading, size, models (`?lecture=Warsh&type=Normal&taille=17×24`) |
| `/romans`, `/romans/demande` | Storefront novels for readers (`?langue=&genre=&auteur=&q=`), asking for one the shop does not have |
| `/histoires`, `/histoires/:id` | Storefront children's stories (`?age=6-8&langue=`), one collection |
| `/packs` | Storefront school lists: school, then class (`/packs/ecole/:id` opens one school) |
| `/packs/:id` | Storefront Pack detail |
| `/panier` | Storefront Cart |
| `/checkout` | Storefront Checkout |
| `/commande/:id` | Storefront: thank you page, then follow the order |
| `/profil` | Storefront Mon espace: orders of this phone, favorites, address |
| `/admin/login` | Login (public, redirects to `/admin` on success) |
| `/admin` | Dashboard (private) |
| `/admin/pos` | POS sale screen (private) |
| `/admin/stock` | Stock search, history, losses (private) |
| `/admin/comptage` | Counting (private) |
| `/admin/produits` | Products list (private) |
| `/admin/produits/nouveau` | Add product (private) |
| `/admin/produits/:id` | Edit product (private) |
| `/admin/categories` | Categories: add, rename, move, order, hide (private, admin) |
| `/admin/commandes`, `/admin/commandes/:id` | Online orders by step, one order (private, admin and manager) |
| `/admin/commandes/:id/preparer` | Filling the box of one order (private, admin and manager) |
| `/admin/commandes/livraisons` | The delivery round (private, admin and manager) |
| `/admin/ventes` | All sales by day; `?vente=id` opens one (private; helpers see only the sales on hold) |
| `/admin/series` | Series of manuels, publishers and who sells them; `?serie=` opens one (private, admin and manager) |
| `/admin/histoires`, `/admin/histoires/:id` | Collections of children's stories, one collection and its titles (private, admin and manager) |
| `/admin/clients` | Clients (private) |
| `/admin/preparations` | School bags: list, arrivals, what to order (private, all staff) |
| `/admin/preparations/:id` | One bag (private, all staff) |
| `/admin/services` | Services and their prices (private, admin and manager) |
| `/admin/horaires` | Opening hours and special periods (private, admin) |
| `/admin/listes` | School lists (private, all staff) |
| `/admin/listes/:id` | One list and its pack (private) |
| `/admin/factures` | Factures (private) |
| `/admin/analytics` | Analytics (private) |
| `/admin/achats` | Achats: drafts, claims, orders, suppliers, arrivals (private, admin) |
| `/admin/achats/arrivage/:id` | One arrival or return: draft, then finished (private, admin) |
| `/admin/achats/arrivage/:id/pointage` | Counting it with a phone (private, admin) |
| `/admin/achats/fournisseurs/:id` | One supplier: his articles, prices, bons (private, admin) |
| `/admin/achats/nouveau` | Order to a supplier: new (private, admin) |
| `/admin/achats/:id` | Order to a supplier (private, admin) |

All `/admin/*` routes (except `/admin/login`) are wrapped in `PrivateRoute` and require Firebase Auth; unauthenticated visitors are redirected to `/admin/login`. The `/` storefront routes are fully public. Route paths are defined in `src/App.jsx`; the POS sidebar (`src/components/Layout.jsx`) links to `/admin/*`, the storefront layout (`src/components/StoreLayout.jsx`) links to the root paths.

---

## Pages & Features

### POS Pages (Dark Theme)

#### Login (`/admin/login`)
- Blue side with the logo, white side with the form. Someone already signed in goes to `/admin`.

#### Sale Screen (`/admin/pos`)
- Sidebar icon navigation (left)
- Top bar: client dropdown selector with "+" to add new client, barcode search input
- Center: cart table with columns: #, code-barre, article (with thumbnail), stock badge (green circle with count), quantity controls (−/+), prix unitaire, total, delete button
- Right panel: Résumé de la vente — sous-total, remise (DH input), TVA mention, TOTAL TTC in dark highlight card, montant reçu input, reste à payer, à rendre
- Actions grid: Ticket, Facture, Sauvegarder, Suspendre
- Large yellow "Encaisser (F5)" button
- Bottom bar: article count, "Vider la liste" button
- Clock + date bottom left, user avatar bottom left

#### Products (`/admin/produits`)
- Product list table with search
- Columns: image thumbnail, name, barcode, category, sell price, stock badge, visibility toggle, actions
- Admin sees: cost price, margin columns
- "+ Ajouter" button opens full product form

#### Add/Edit Product (`/admin/produits/nouveau` or `/admin/produits/:id`)
- Always open: name, codes, photos, prices, category (or manuel), brand, tags, stock. Folded, with a one-line summary: vente en gros (boxes), couleurs et tailles, promotion et badge, livre, description, produits liés.
- Opened from the short form on one part with `state.section`; what was typed there comes in `state.prefill`.

#### Clients (`/admin/clients`)
- Client list with search, filter pills (Tous/Particuliers/Entreprises)
- Table: name, phone, ICE, type badge, total spent, purchases count, last purchase
- Click opens detail: full info + purchase history timeline
- "Générer facture consolidée" with date range picker
- "+ Ajouter" opens form: name, phone, ICE, type, address, notes

### Storefront Pages (Light Theme, Mobile-First Responsive)

#### Home (`/`)
- Search, "Votre liste scolaire" (packs) and Manuels, then every category with products, promotions of today, "Les plus demandés" (`isFeatured`, then `totalSold`).

#### Categories (`/categories`, `/categories/:slug?sub=&type=`)
- See "Categories" below. Everything chosen (sub, type, format, filters, sort) is in the address.

#### The other pages
- `usePage(title, { bar, search })` puts the title in the blue bar of a phone. `bar: true`: the page has its own button at the bottom, the tabs are hidden. Shared pieces in `src/components/store/ui.jsx`.
- Manuels: three lists (level, class, subject; `Choice` in `ui.jsx`), then books by subject; only what has books. Opens on the last class. Photos stay square everywhere (2000×2000, book as tall as possible); in the rows (`BookRow`) one book fills the portrait frame, a pack is shown whole. A yellow banner leads to `/examens`, for the class shown when it has revision books.
- School list (`PackDetail`): `isLocked()` = books locked, supplies free, unless `packItems.lock` says otherwise (padlock in `/admin/listes/:id`). A free article can be unticked or swapped (`swapOptions()`: same type if the product has a third level, else same first word on the same shelf; and same sizes, or same pages, format and ruling). "Fille / garçon" puts products tagged `fille` or `garçon` first. `bagOffers()`: `upsellProductIds`, else the school bags.
- In the cart a list is one line with `components` (each with its name, and `asked` = the article of the list it replaces), `typedLines`, `leftOut`, `kid`, `ratio` (discount of the pack). The order keeps them, and Commandes shows them. "Changer" never offers an article already in the list.
- Books are covered for free at the shop only, after payment. Say it only for lists and pickup.
- Checkout is one page, cash only, no promo code. The shop calls every client to confirm.

## Delivery and client orders
- `/settings/delivery` (public read, admin write, "Prix de livraison" in Commandes): `home` (Marrakech), `cities` on or off, `city`, `far`. Lists and packs are delivered in Marrakech only. The client pays the whole price.
- No client account. A phone keeps the ids of its orders (`src/lib/myOrders.js`) and reads each one by id; the rules allow `get`, never `list`, to the public. Never go back to finding orders by phone number.
- Boxes (`bulkOffers`) on the product page: photo, price, price of the same pieces one by one and the % saved, only when enough is left (of the color chosen). In the cart a box is its own line (`lot: { name, quantity }`): `qty` stays in pieces, the buttons add or take out a whole box.
- A card (`ProductCard`) shows the first box above the price ("Boîte de 50 : 75 DH"); it opens the product with the box chosen. `boxesOf()` in `shop.js` says which boxes can be sold. Planned (owner's idea): a starter pack page for bureaus, linked to a catalogue; a page with only the boxes waits for it.
- `cleanPhone()` checks and normalizes a Moroccan number.

---

## Stock Management
- **One total quantity per product** (shop and depots together). No quantity per depot.
- Every change goes through `src/lib/stockMoves.js` (`moveStock`, `countProduct` from `useProducts`). It adds or subtracts on the server with `increment()`. **Never write `totalStock` or a variant's `stock` from a value read earlier.**
- Every change adds a line to `/stockMovements` (type: sale, return, order, order_cancel, receive, receive_cancel, supplier_return, count, correction, loss). It is never edited or deleted.
- `countedAt` missing = never counted: shown "?" / "à compter". Such products can still be sold. A negative total means the count was wrong: "à vérifier".
- `stockByVariant: false` = colors sharing one code, counted as one total. Use `variantStock()` to know if a color is available. `stockByVariant: true` = each color counted apart: the caisse then asks which color. Typing the quantities of the colors in the full form counts the product.
- A POS sale is one batch: sale, items, stock and client are saved together.
- An online order takes stock when an article goes in its box, like a bag, and gives it back when taken out or cancelled (`stockTaken` = accepted before that rule). Packs carry their `components`.
- Codes: `barcode`, `codes[]` (short codes like `cca5`), `bulkOffers[].code` (boxes, `quantity` units each), variant barcodes. Look them up with `findCode()`.
- Supplier orders are received by an arrival (see Achats): `quantityReceived` adds up over deliveries. Status goes envoyée → partielle → reçue, or clôturée (no stock change).
- `isOutOfStock` is an old field: ignore it.

## Categories
- Three levels at most: category, subcategory, type (`categories.parentId`). A product carries its path: `categoryPath = [category, subcategory, type]` (ids; old products can hold names). `subcategory` = the second one. Manuels and packs have their own pages.
- The 5 main ones: Fournitures scolaires, Bureau & Impression, Livres & Culture, Sacs & Accessoires, Jeux & Electronique (educational games, and mouse, keyboard, earphones...). Subcategory = what the product is; tags = its details.
- Site: `useShopTree()` gives only visible categories that have products, in the owner's order. `src/lib/shop.js` (pure) holds the tree, links, search and sort: sold-out products always come last.
- `readName()` takes the format (A4) and the ruling (grands carreaux) out of a name, shown as tags on the card; they are also filters. The ruling buttons show only while the subcategory has no types.
- A product without a price shows "Prix en boutique" and can't be ordered. One with colors opens its page instead of going in the cart.
- Changes only in `/admin/categories` through `src/lib/categoryMoves.js`: products are changed first, then the category, so doing it again finishes a move that was cut. A slug never changes after creation.
- `categories.image` = own picture; otherwise found by a word of the name (`categoryImage()`).

## Coran (`/coran`)
- The subcategory named "Coran" (inside Livres & Culture) opens this page everywhere (`linkTo`). `src/lib/coran.js` (pure) reads the reading (Warsh, Hafs), size, zip and tajwid from the name, Arabic or French, and the tags. An Arabic Coran without "tajwid" / "تجويد" is "Normal".
- Its types (Porte-Coran, Tasbih) are other articles: each gets its own part at the bottom, never offered "with" a Coran.
- No promo look on Corans (owner's choice). Several at once: a lower price, asked on WhatsApp; the page gives no percentage or quantity (owner's choice).
- Photos of Corans are real ones from the shop. Never draw or generate Quran text.

## Révision et examens (`/examens`)
- Chrono Bac, 20/20...: bought by the student, not asked by the school. The shelf "Révision et examens" (inside Livres & Culture, `isExams`) opens this page. A manuel named "Chrono Bac" or "20/20" is shown here too, and never in Manuels.
- `src/lib/examens.js` (pure): `readExam()` takes class, subject, collection and semester from the name ("20/20 Maths 3AC Semestre 1", "الدورة الأولى"). One product per semester. The subject is what comes before the class ("Maths 2BAC SVT" is maths). "Tout-en-un" and "3-en-1" are "Plusieurs matières", found also under each subject they name (`isFor`).
- A pack is a `madeOf` product of the same shelf: shown first, with the covers of its books when it has no photo.

## Romans (`/romans`)
- For readers only. Three shelves inside Livres & Culture: "Romans" (this page), "Romans scolaires" (asked by a teacher), "Histoires pour enfants". "Ranger les romans et histoires" in `/admin/categories` proposes who goes where (`SortBooks`, `guessShelf`), shown while something is out of place.
- `src/lib/romans.js` (pure): `readRoman()` takes author, language, series and part from `bookInfo`, else from the name ("Titre - Auteur", "Tome 2", "الجزء الثاني"). `bookInfo.series`, `part`, `genres` (`ROMAN_GENRES` first), `pick` = the sentence of a "coup de cœur" (empty = not one; shown as "Nos coups de cœur", never with a person's name), all typed in "Livre" of the full form.
- A sold-out novel is "Sur commande", never "Épuisé": it is asked on WhatsApp, the shop answers with price and delay. So a novel can be on the site before the shop has it.
- A novel without a photo gets a plain cover with its title (`Cover`). Never copy a real cover.

## Histoires (`/histoires`, `/admin/histoires`)
- Children's stories come in collections: `/storySeries/{id}` (public read; `name`, `publisher`, `language`, `price`, `packPrice` 0 = no pack, `from` and `to` = ages, `codes[]`, `audio`, `image`, `pages[]` = photos of the inside, `isVisible`). `src/lib/stories.js` (pure) holds everything.
- Each title is a normal product with its own stock, named "Titre - Collection", carrying `story: { series, n, title }`; its `description` = one sentence on the story, because parents want to know what is inside. The pages of a category leave them out; search finds them.
- A pack = one of each title, never counted apart: opening one changes nothing. Its stock is the title we have the least of. In a cart or a sale it is one line with `components` (`story: true` online, `packId` in the caisse).
- Many titles have no barcode: the code of the collection (short, or the one on the pack) opens the list of titles in the caisse (`StoryPicker`).
- Titles are pasted, one per line: `2 Titre | phrase` (`parseTitles`). All the books of a collection have the same price and the same ages (owner's rule): both are set on the collection only, and changing one changes every title.
- No themes (owner's choice): collections, age, language only. Le Bibliobus stays in "Romans scolaires": private schools ask for it.

## Séries (`/admin/series`, admin and manager)
- A series = the same manuel for several classes. `src/lib/series.js` (pure) reads it in the name (`seriesName()`: without class, level, "Pack", "Fichier de l'élève"...), so nothing is typed. `products.series` only when someone corrected it (`'-'` = in no series).
- One series = one title and one subject (Sigma PC and Sigma SVT are two). `cleanSeries()` takes out Arabic classes, also badly written ("التاني إبتدائي"), and "Document". Same title with two subjects and no subject in the name: split as "المنير, Maths". Primary and collège of one title stay together. Subjects: `MANUEL_MATIERES`, and the words that say them in `SUBJECTS` (`productSmart.js`).
- `publisherKey()`: "SMLS" and "SMLS Edition", "DAR ALOUMA" and "Dar Al-ouma" are one house (`sameHouse()` also compares Arabic with French by the consonants, always asked before merging); the page asks which name to keep and writes it everywhere (`manuelInfo.edition`). `knownPublisher()` corrects it when typed.
- Who sells it: `suppliers.owns` holds publishers and series (`setSeller`, `sellerOf`, `sellerPlan`), admin only. A series goes before its publisher in `ownerOf()`, used by orders and arrivals. A house nobody else sells is given to a general supplier (Al Ilmia).
- ✕ on a book of a series (`leaveSeries`): it goes to the series its own name says, else `'-'`; "Annuler" for 8 seconds. A book in no series has "Remettre dans sa série" on its sheet, for all those of the same title at once.
- A supplier with the name of the publisher is its seller without choosing it.
- Only books follow a publisher: the brand "EXPRESS" (tape, pens) is not "Express Publishing" (`ownerOf`).
- `missing` = classes between the first and the last one we have, never for an Arabic title (often made for some classes only), nor for a class someone said does not exist (`products.noClass`). Same series shown on the product (`SeriesLinks`) and on the site ("La même série").
- Next: "Commande de la rentrée" = books of the school lists, grouped by supplier, quantity from last season's sales. Nothing is ever returned to suppliers (owner's rule).

## Products page (`/admin/produits`)
- `src/lib/productSmart.js` (pure) works everything out: class and subject read in a French or Arabic name, shelf and publisher taken from the closest products, look-alike names, duplicates, what is missing, new prices.
- One field: a known code opens the product (`ProductSheet`), an unknown one starts a new product. The caisse and the counting page send unknown codes here with `state.newCode`. `ProductForm` stays the full form.
- Filters follow the category (`READ`, `facetsOf`): subcategories and brand, or class, subject and publisher for manuels, always with only the values that exist and their count.
- Pictures: `shrinkImage()` before every upload.
- Lists to fix (`VIEWS`): no price, code, photo, category, duplicates, sold under the buy price. The list is fixed when the filter changes, so a corrected row stays in place, in green.
- Sell prices are changed only with `savePrices(pricePlan(...))` or the full form: both write `/priceChanges` (never edited) in the same batch. A product with colors is sold at the price of each color, so they change too. Box prices don't.
- `products.dupOk` = keys of duplicate groups someone said are different articles. A product used in a pack, an open bag or a book set can't be deleted.
- `code` typed: 8 digits or more goes in `barcode`, otherwise in `codes`. Both work the same everywhere; one is enough.
- Prices are typed as on a supplier's invoice (`PriceFields`): his price − his discount = buy price (`buyPrice()`), then the sell price, or buy price + %.
- Two kinds only: product and manuel. Packs have their own page. `sku` and `basePriceWholesale` are old fields: not shown any more; an old `sku` becomes a short code when the full form is saved.
- `badge` (`nouveau`, `vedette`) shows on the photo on the site; an active promotion shows its % instead. `getPrice()` gives the price of today everywhere: site, caisse, bags, packs. Use it, never `basePriceSell` alone. On the site, `PhotoTag` draws it on every photo (cards, novels). A promotion is shown with `PromoTag` (large, red) and `PROMO` on tickets; `saleItems.regularPrice` keeps the normal price.

## Caisse
- Each computer has a desk number (1, 2, 3) kept in its browser (`src/lib/desk.js`). It starts the sale number, and is not printed apart. The seller's name is saved on the sale, never printed.
- Sale number: desk-day-sequence (`2-251226-014`), one sequence per desk, so it works without internet.
- Lines have a `kind`: `sale`, `return` (client gives back) or `brought` (a shop owner supplies it). The last two are saved with a negative quantity.
- Unpaid bons ("Sur le compte") need a registered client: `paymentStatus` (paid / partial / unpaid), `paidAmount`, `dueAmount` (negative = in the client's favor). They print twice: "Copie client" and "Copie magasin".
- Tickets share `TicketParts.jsx`. The sale ticket (owner's order): younasser.ma and "Librairie Younasser SARL AU", number, date, client if any, articles (quantity, name, price of one, total), subtotal and discount if any, total, paid and left if not all paid, thanks, address and phone. Kept clean: no desk number, no exchange rule, no frames.
- Tickets are printed with `printTickets()`, one page each so the printer cuts. Print full product names, one row per article (`TicketLines`: narrow font, bundled).
- Cash only. Discounts: admin and manager, not cashier.
- A price can be changed for one line of one sale (`PriceSheet`, `editLine`): products by admin and manager, services by everyone. `saleItems.priceTyped`, and `regularPrice` = the normal price when lowered (shown like a promo). The product never changes.
- "Modifier" in Ventes (admin) opens a sale of the caisse again: `src/lib/editSale.js` (pure: who can be changed, the money, the stock difference), `useSaleEdit` saves in one transaction. Same number, same time, `sales.edits` keeps who, when, before and after. Paid sale: only the same day, the difference is given or asked now. Bon on an account: any day, only `dueAmount` moves. An earlier paid sale takes a "Retour", so the drawer of today stays right. Not with a facture, nor for bags and online orders.
- While changing, `editing` lives with the cart (`POSCartContext`): never save such a cart as a new sale.
- "Chercher" (`FindProduct`): name, price ("250" or "200-300"), several at once with the boxes; one tap on the name still adds one.
- A code, or its last 4 digits or more (`allByEnd`), adds the article at once. The list opens only when several articles answer to it (`addHits`).
- A scan made while the cursor is in a quantity adds the article (`leaveQty`).
- No internet: Firestore keeps writes on the computer (`commitSale`), and `public/sw.js` opens the app. Never `await` a plain write in the caisse: it only answers once online.

## Horaires (`/admin/horaires`, admin only)
- `/settings/hours` (public read, admin write): `days.mon..sun` = one or two `{ from, to }` (none = closed, `to` before `from` = after midnight), `periods` = `{ name, start, end, ranges }` that replace the week (Ramadan, summer, a closed day). `src/lib/hours.js` (pure) writes every text and what Google reads; `HOURS` there is used until something is saved.
- Shown by `<Hours />` in the footer and at checkout, "Ouvert jusqu'à 23h" by the clock of the device. Google Maps is separate: changed by hand.

## Packs of products (section "Pack" of the full form)
- `src/lib/compose.js` (pure). Three kinds, never two on one product:
  - `products.madeOf: [{ ids, quantity }]` = made with other products (Reliure `ppa4`, Taoki). No stock of its own: `withMadeStock()` works out `totalStock` and `countedAt` in `ProductsContext` (and in `scripts/pages.js`), so never trust those two fields read straight from Firestore. Several `ids` = one of these (size of the spirale), the first is the usual one. `applyStock` opens the pack: its articles move, each movement keeps `pack: { id, name, delta }`. Never counted, never with colors. `priceFollows: true` (toggle in "Pack") = it costs the sum of its articles: `withMadeStock()` works out `basePriceSell`, `promo` (same %) and `insidePrices`; `getPrice()` also counts the promotions of the articles. Its price is never typed (`pricePlan` leaves it).
  - `products.pieces: [{ name, code }]` = books never sold apart (Kid's Zone). One product, one stock, in sets. `findCode()` returns `piece`; the caisse keeps `got` on the line, a bag or order `pieceGot`, and the stock moves once every book is scanned.
  - `products.setParts` = sealed pack with its own code and quantity ("Ouvrir un pack").
- A sold pack keeps what was inside: `saleItems.made` and `components`. Sales count under the pack; `dayStats.k` = units of its articles.
- Buy price of a pack = its articles (`getCost`). `planBags` asks to order the articles, not the pack.
- Books of a pack scanned one by one in the caisse: the pack price is offered when it is lower (`packInCart`).

## Services (`/admin/services`, admin and manager)
- Photocopies, prints, plastification: `/services/{srv_...}` = `name`, `code` (`FC`), `tiers: [{ from, price }]` (price of one by quantity), `active`, `order`. No stock, never in Stock, Comptage or Achats. Not on the website yet.
- What one costs is in `/productCosts/{same id}` (admin only), so profit and Analyses (group "Services") work like for a product.
- Caisse: buttons under the scan field, or the code, then the quantity (up to 4 digits right after a service). `src/lib/services.js` (pure): `tierPrice`, `betterDeal` ("50 coûtent moins cher"). A cart line has `serviceId`, `tiers`, `note`; `saleItems` has `serviceId` and `productId: null`.
- Stamps (order, advance, pickup day) are for later.

## Client Accounts
- `/admin/clients` = who owes money. `/admin/clients/:id` = the bons of one client: tick several, see one total per article, give a discount, record a payment.
- For every sale: `total = paidAmount + discountGiven + creditUsed + dueAmount`. Only `src/lib/accounts.js` changes these. Refunded sales have `dueAmount: 0`.
- A payment over several bons is one transaction and one document in `/payments` (`bons`, `parts`, `discount`, `amount`, `left`). Cancelling it uses `parts` to put each bon back.
- `clients.discountPercent` = usual discount, filled in when paying the account. `creditBalance` and `debtBalance` are old fields: ignore them.
- Thermal tickets: heavy sans-serif, 13px or more. Thin or small text prints badly.

## School Lists
- One pack = one school, class and year. `listImage` is the school's own page (a picture of the PDF page), shown and printed from `/admin/listes`, and linked on the public pack page.
- The pencil of a school (`SchoolSheet`): `schools.photo` (copied on its packs as `mainImage`, for the cart), its name, one discount for all its lists. The discount of one list is at the bottom of its page. `discountOf()` reads it, also for old packs with a fixed price. It is for the website only: Sacs keeps normal prices, a discount there is typed by hand (owner's choice).
- A list always belongs to a school: each school chooses its own books, so no general packs and no suggested lists.
- `packItems.listText` = the line as the school wrote it; `check: true` = product guessed by `matchProduct()`, a person must confirm it. A pack can't go online while a line has no product or is not confirmed.
- `listLines` on a pack = lines read from the paper, waiting to be merged into a pack that already had items (`mergeLines()` never changes what is there).
- Prepared list files (`{ younasser: 'listes', school, year, pages: [{ grade, image, lines }] }`) and PDFs are read by `src/lib/listFiles.js`.
- Pack prices always follow today's product prices (`withPrices()`, `usePacks`). `packs.contents` = short copy of the items, written by `savePackItems`, so a list of packs can be priced without reading `packItems`.
- Link to a product with `product.path`: Arabic names all give the same slug.

## Sacs (school bags, `/admin/preparations`)
- The counter works on paper: a two-part numbered ticket book. One half is clipped to the list, the other goes to the parent. One number per child; lowest number = first served.
- Order of work: school and class, scan, then "Terminer le sac": ticket number, phone, name, advance, and the total ticket prints. **The number comes from the paper ticket, the app never gives one.** Until then `number` is null (group "En cours"). `free: true` = no list, everything scanned is added. A scan adds one article (a box code: its quantity); a number typed after it sets the count; the tick fills the line.
- A number belongs to one bag per school year (from March, `currentSchoolYear()`): `/counters/bag-{year}-{number}` = `{ bagId }`. Bag ids are random. Typing a 4-digit number in the caisse opens the bag.
- Lists of the pile can be typed ahead with their number, so "À commander" counts their books. If someone then gathers that ticket as a new bag, the pile entry gives up its number (`merged: true`, hidden).
- `src/lib/bags.js` holds all the logic (pure), `useBagActions` every change (always a transaction that reads the bag again). Never write `lines` any other way.
- Stock leaves when an article goes in the bag (`bag`), and returns when it is taken out (`bag_out`). The pickup creates a sale (`source: 'bag'`) without moving stock.
- `paid` = money received, `spent` = value already taken. Pickup can be partial: the rest stays in "Pris, incomplets". Prices are those of today (`todayPrices()`), except articles already taken and a price typed by hand (`priceFixed`). `printedTotal` = what the paper ticket says; the page warns when it changed.
- Book sets: `products.setParts` = the books inside a sealed pack. The pack and each book have their own code, price and quantity. A list line is complete with one sealed pack or all its books. "Ouvrir un pack" (Stock) turns one into the other.
- `planBags()` shares the stock between bags and online orders, whoever asked first; between bags the ticket number decides: which bags still wait, which arrived book goes where, what to order. `products.hardToFind` warns the parent when ordering.
- Helpers fill and hand over bags; only a manager cancels one.
- Erasing a bag's sale in Ventes takes its money off the bag (`eraseSale`); with no sale left the bag is cancelled. A refund doesn't: it is counted as money given back.

## Commandes (online orders)
- `src/lib/orders.js` (pure) and `useOrderActions` hold everything; every change is a transaction that reads the order again. All open orders are read once, in `OrderNotificationsContext` (`useOrderNotifications().orders`, each with `lines`, `lacks`, `step`).
- `orders.lines` = one line per article, same shape as a bag's lines, plus `key`, `item`, `ratio`, `asked`, `later`, `lost`, `have`. Written at the first change; before that `linesOf()` builds them from `items`. `withItems()` rebuilds `items`, subtotal and total, which is what the client reads. Prices stay those the client saw.
- Number: `number` 1, 2, 3 per school year (`/counters/web-{year}`), shown `W01`. Given by the first back office page that sees the order. It never mixes with the paper tickets.
- Steps (`stepOf`): `call` → `pack` → `ready` → done, or `wait` (`hold: true`, the client waits for a missing article). When it is there, the order comes back to `call`. "Le reste maintenant" marks the missing lines `later`: the rest is sold, then the order waits for them.
- `lost` = not found on the shelf: the stock number doesn't count for that line until it goes up. `have` = checked by hand though never counted.
- Paid (`handOver`) = a sale (`source: 'order'`, number `W01`, then `W01-2`), delivery included as a line; stock doesn't move. Every trip is paid: `feesPaid` = trips already paid, `deliveryFee` = the next one (same price again when something is left to deliver). `cashOut` = money the driver still has to bring back.
- Helpers have no access: they gather from the printed paper (`printGather`), then someone ticks "Tout est là" or scans.

## Achats
- `/arrivals/{id}`: one bon de livraison (`kind: 'in'`) or a return to the supplier (`'return'`). `draft` (saved while typing) → `done` → `cancelled`. Admin only; only a draft can be deleted.
- Line: `qty`, `listPrice`, `discount` as on the paper; `sell` only when typed. `counts.{line key}` = what the phone counted (`got`, `ok`, `barcode`), written one field at a time so computer and phone can work together. Stock gets `got`, the bon's total uses `qty`.
- `finish()` in `useArrivalActions` does everything in one transaction: stock, buy prices, new products (hidden until they have a photo), sell prices (`writePrices`), the linked order. Missing pieces = `claim: 'open'` → `received` or `dropped`.
- `/productCosts/{id}.offers.{supplierId}` = last price of each supplier (`listPrice`, `discount`, `cost`, `code` = his own code). `suppliers.owns` = his publishers, brands or series: the best price is his. `src/lib/purchases.js` (pure): `bestSupplier`, `betterThan`, `ownerOf`, `linkLine`, `sellOf`.
- Books: the price on the paper is the printed one, so it becomes the sell price; the old one is shown and one tap keeps it. Other articles keep their sell price.
- `src/lib/readBon.js` reads a computer-made PDF (quantity × price − discount = total finds the columns) or a prepared file: `{ younasser: 'arrivage', supplier, number, date, total, lines: [{ code, name, qty, price, discount }] }`. A scan can't be read.
- A name that is only close must be confirmed (`check`); a line without a product stops the arrival.
- `oldBon: true` ("Ancien bon, ne pas toucher au stock"; `stock: false` in a prepared file) = articles and prices only: no stock move, no claim, new products stay "à compter". For bons received before the app was used.
- A prepared file's line can also carry `sell`, `shelf` (names: category, subcategory, type) and `tags`: an unknown article with a `shelf` becomes a new one by itself.
- Payments to suppliers are not handled yet: waiting for the owner.

## Tableau de bord (`/admin`, admin only)
- `src/lib/day.js` (pure) works out everything, `useDay` reads it: the 7 days before once, today live. Profit is hidden until asked, and the articles of the sales are read only then (`useSaleItems`, once per sale).
- Sold = sales of the day without the refunded ones, returns taken off. Profit = sold − buy prices − discounts given later; articles without a buy price are left out and counted apart.
- One cash drawer for the shop: caisse (`paidAmount` less what a payment of today added) + bag payments of the day + online orders + old bons paid − money given back. `cashOut` = part still with the driver.
- Best sellers come from `/stockMovements` of the day (a bag counts when it is filled).
- Its lines open a page on the right list with `state`: Commandes `step`, Sacs `tab` or `group`, Stock `filter`, Produits `view`.

## Analyses (`/admin/analytics`, admin only)
- Each finished day is summed up once in `/dayStats/{2026-12-26}` (`sold`, `count`, `p` = units and value per product, `m` = stock moves, `w` = units given to someone who waited), so a year is read in a few hundred documents. `useStats` makes the missing ones and saves them; today is worked out live. All the rest is pure, in `src/lib/stats.js`.
- No buy price in a summary: today's are used, so filling one in corrects the past.
- **Whoever changes a sale of an earlier day must delete its summary in the same batch** (`dayStats/{saleDay(sale)}`): done in Ventes (refund, delete) and in client payments with a discount.
- Compared with the same length of the period before. Discounts are shared between the articles of a sale.
- Asleep: supplies with no sale for 6 months; manuels with none since the last rentrée began (July). Judged only when the app has known enough months.
- "À prévoir": July to September, days with nothing left (stock worked back from today with `m`, Sundays out) and units people waited for (`w`, plus bags and orders still waiting).

## Sauvegarde (`/admin/sauvegarde`, admin only)
- Downloads every collection as one JSON file, without photos. A new collection must be added to `COLLECTIONS` in `src/lib/backup.js` (`dayStats` is left out: it is worked out again). There is no way back from the file yet. The date of the last copy is kept in the browser.

## Factures
- One document per facture in `/invoices/{year}-{seq}`, number `FA000023/26`. `createInvoice` saves number, facture and bons in one transaction: no gap, no duplicate. The counter is `/counters/invoices-{year}` and restarts each year; its first value is typed once, to continue the old system.
- Never edited or deleted, only cancelled (admin). The number stays used and its bons can get a new facture. A sale with a facture can't be refunded or deleted before that. The date is always the day it is made.
- Made from the caisse (last sale), Ventes, an order, or several bons in a client's page. `sales.invoiceNumber` marks a bon that has one.
- Prices include TVA. `products.tvaRate`: 0 by default. Droit de timbre 0.25% (cash). Warning above 5000 DH. `brought` lines are left out.
- Company details: `COMPANY` in `src/lib/invoices.js`. A4 layout: `.facture` in `src/index.css`, pages cut by `invoicePages()`: white page, little ink (it is also printed on the black-only printer), a box for "Cachet et signature", no Arabic name (owner's choice).
- "Bon A4" (caisse and Ventes) = the bon de livraison: the sale of a ticket, with its number, on an A4 page to stamp (`BonPage`). Same page as the facture (`A4.jsx`), no TVA, no droit de timbre, no number of its own, nothing saved.

## Back Office Design
- Blue `#0D47A1`, yellow `#FFC107` (main action, dark text on it), ink `#14213D`, grey text `#52617A`, ground `#F3F6FB`. Font Nunito, heavy weights, large numbers.
- Every page title ends with the yellow dot of the logo (`<Dot />`), also on the site.
- The yellow dot moves in three places only: loading (`dot-jump`: a real bounce, flat on the ground, then a small second jump; `<Loading />` = three dots, `LoadingSpinner` = the dot of the logo; never a "Chargement..." text), the thank you page (`dot-grow`: the dot becomes a ✓), the Commandes badge (`dot-pulse`, until this device opens Commandes). No animation between pages.
- Computer: blue side menu. Phone: bottom tabs. Touch targets at least 44px. Short animations only (`press`, `item-rise`, `sheet-up` in `src/index.css`).
- Done so far: menu, tableau de bord, analyses, commandes, ventes, `/admin/pos` (caisse), `/admin/stock`, `/admin/comptage`, achats, clients, lists, bags, factures, products, histoires, services, login, sauvegarde. Other pages get it when they are rebuilt.

## Key Technical Notes
- Tailwind v4: colors defined in `@theme` block in `src/index.css`
- No `tailwind.config.js` — delete if present
- Vite plugin: `@tailwindcss/vite`
- GitHub Pages: `base: '/'` in vite.config.js (custom domain `younasser.ma`, no repo-name subpath needed)
- Real pages for robots: after the build, `scripts/pages.js` reads the public data and writes one HTML file per product, category, school and list (title, photo, price for Google and link previews) and `sitemap.xml`. It runs at each push and every hour from 7 to 22 (`deploy.yml`); if the data can't be read the hourly run stops and the site stays as it is. GitHub switches the hourly run off after 60 days without a commit. Anything newer is opened by `public/404.html`: fine for people, "not found" for robots
- Two apps to install from the site: `younasser.webmanifest` (the shop) and `caisse.webmanifest` ("younasser Caisse", white icon, scope `/admin`). `chooseApp()` in `index.html` puts the right one for the address; `src/lib/install.js` and `<InstallApp>` = the button (Profil, menu of the back office), steps for an iPhone, nothing once installed. `scripts/pages.js` writes real pages for the main `/admin` addresses, so the app never goes through `404.html`
- Logo: `public/favicon.svg` (white y, yellow dot, blue `#0335B0`), used on every platform; PNG and ICO copies next to it. `partage.jpg` = picture shown when a page without a photo is shared
- Firebase config in `.env` with `VITE_` prefix
- All Firebase imports from `src/firebase.js`
- Products are loaded once via `ProductsContext` (no variants in the listing query — variants are fetched on demand per product). See `firestore.indexes.json` for the required composite indexes; create them in Firebase Console > Firestore > Indexes (or `firebase deploy --only firestore:indexes` once a `firebase.json` exists):
  - `products`: isVisible (asc) + isManuel (asc) + isFeatured (desc)
  - `products`: isVisible (asc) + categoryPath (asc)
  - `products`: isManuel (asc) + manuelInfo.level (asc)
  - `orders`: status (asc) + createdAt (asc) — not used any more (orders are read by `status` alone)
