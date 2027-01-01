# Brew Log — Quick User Guide

> 🔗 Open the app: **https://sorawitlt.github.io/Coffee-Tracking-App/**\
> ฉบับภาษาไทย: [USER_GUIDE.md](USER_GUIDE.md)

Brew Log helps you **log brews, time them step by step, and tells you the one thing to change next time.**
Works on phone, tablet and computer, works offline, no sign-up.

---

## 1. Install it (recommended, one time)

Installing makes it open like a normal app, work offline, and **lowers the risk of losing data**.

| Device | How to install |
|--------|----------------|
| iPhone / iPad (Safari) | Share ⬆️ → **Add to Home Screen** |
| Android (Chrome) | Menu ⋮ → **Install app** |
| Computer (Chrome / Edge) | Install icon ⊕ in the address bar → **Install** |

> Open the app online once; after that it works offline.

---

## 2. Get started in 3 steps

**Bottom menu:** ☕ Brew · 📖 Log · 🫘 Beans · 📊 Insights · 🧭 Guide\
**Top right:** 🌐 language (ไทย/English) · 🌓 theme · 💾 My data

1. **Add beans** — 🫘 Beans → **+ Add beans**. Enter name, roast date and bag weight (add the price to see cost per cup).
   The app counts days since roast and deducts the remaining weight automatically.
2. **(Optional) Add gear** — same tab → **⚙️ Gear** → **+ Add gear**. Type your model in
   **📚 Find your model in the catalog** (e.g. `DF64`, `Flair 58`, `V60`) and tap the match — the app fills in type,
   brand, model and **grind scale**, and shows a spec card with notes and **sources** (see 2.1).
   Not listed? Enter brand, model and grind scale yourself — the scale lets advice use real settings,
   e.g. "Grind 1 step finer (20 → 19)".
3. **Brew** — ☕ Brew → pick a method and beans → **▶ Start brewing**. Values come from the standard recipe or your last brew.

### 2.1 Reference catalog (gear · varieties · origins)

| Part | What's in it | Where it's used |
|------|--------------|-----------------|
| **Gear**, 44 models | Grinders (e.g. DF64 Gen 2, Niche Zero, Comandante C40, 1Zpresso, Baratza, Fellow) · brewers & espresso (e.g. Flair 58 Plus 2, Hario V60, AeroPress, Gaggia, La Marzocco) · kettles · scales · filters | Gear form → auto-fill + spec card |
| **Maker's recommended grind** | Only where the maker publishes it (e.g. Comandante: espresso 7–13 clicks) | Brew form → under "Grind setting" you see "Maker suggests …" for the chosen method |
| **Varieties** | International, from World Coffee Research (Typica, Bourbon, Geisha …) + Thai varieties from the Department of Agriculture (Chiang Mai 80, Chumphon 2 …) | Bean form → "Variety" suggestions |
| **Origins** | Producing countries + Thai origins (e.g. Chiang Rai – Doi Chaang / Doi Tung, per the GI register) | Bean form → "Origin" suggestions |

- **Every entry is sourced** — open "Sources" on the card to visit the maker's or institution's page. Each source is labelled
  (Manufacturer · Institution · Community) and dated.
- **Your own settings are kept** — a custom name (e.g. "Home DF64") and a grind scale you calibrated to your true zero are not overwritten.
- **Gear you added earlier** — open it; the app guesses the model from its name ("Is it one of these?"). Tap to link.
- **No roaster list** — roasters change too often to keep accurate. The "Roaster" field suggests names you entered before.
- Full list with links: [docs/CATALOG.md](CATALOG.md)

### 2.2 Not sure how to brew? (🧭 Guide)

- **Choose:** pick a bag, the taste you want and how you drink it. The app suggests a method with its reasons, starting values and an alternative.
- **Methods:** taste, pros and cons, step-by-step animation, videos (online only) and sources for all 9 methods.
- **Menu:** iced coffee, milk coffee, matcha and teapot tea, with every amount in grams (see 2.4).
- **Gear:** starting grind settings for your grinders, and what is or isn't worth buying.

> Add your gear and roast levels, and rate your brews, to get better suggestions. They come from written rules, not AI.

### 2.3 Choose a recipe / technique

Below the method there is a **Recipe / technique** field. Picking one fills in coffee, water, temperature and steps (if you've brewed that recipe before, you get your last values for it).

| Method | Recipe | Coffee : water/shot | Time |
|--------|--------|---------------------|------|
| Espresso | Flat 9 bar (starter) | 18 g → 36 g | 25–30 s |
| Espresso | Preinfusion 3, then 7 bar (Flair) | 18 g → 40 g | 25–40 s |
| Espresso | Declining pressure (Decent) | 18 g → 36 g | 25–35 s |
| Espresso | Lever style 3 → 9 → 6.8 bar | 18 g → 36 g | 30–50 s |
| Espresso | Low pressure 6 bar | 18 g → 36 g | 30–40 s |
| Espresso | Blooming (Scott Rao) | 18 g → 36 g | 60–70 s |
| Espresso | Turbo 6 bar (2020 research) | 15 g → 40 g | 10–20 s |
| Espresso | Allongé 1:5 (Scott Rao) | 18 g → 90 g | 30–40 s |
| Espresso | Ristretto 1:1 for dark roasts | 18 g → 18 g | 40–60 s |
| V60 | 4:6 (Tetsu Kasuya) | 20 g : 300 g | 3:30 |
| V60 | Pulse pour (James Hoffmann) | 15 g : 250 g | about 3:00 |
| V60 | Single pour (Scott Rao) | 22 g : 360 g | 2:00–4:00 |
| V60 | Iced (James Hoffmann) | 16 g : 150 g + 100 g ice | 2:30–3:00 |
| Kalita Wave | Pulse pour (Stumptown) | 21 g : 345 g | about 3:00 |
| Flat-bottom (B75) | Three pours (Timemore, starter) | 15 g : 225 g | about 2:30 |
| Flat-bottom (B75) | Two pours (The Basic Barista) | 15 g : 250 g | 2:30–3:00 |
| Flat-bottom (B75) | Single pour (Eight Ounce) | 15 g : 245 g | about 2:30 |
| Flat-bottom (B75) | Fast four pours (Du Jianing) | 16 g : 240 g | 1:40 |

- **Pressure chart** (espresso): see it before you start; while the timer runs, a marker shows how many bar you should be at. Works with any lever machine that has a gauge.
- **Steps and sources**: open it for links to the source, and for what the source leaves out or disagrees on (values the app had to set).
- **Iced recipes** have a separate ice field. The ratio already counts the ice.
- **Advice after brewing uses the chosen recipe's own limits**, so a 15-second turbo or a 65-second blooming shot isn't called a fault.
- Changing recipe clears the grind setting, because each recipe needs its own.

### 2.4 Make iced drinks, milk drinks, matcha and tea (🧭 Guide → Menu)

1. Pick a drink, then the cup size, strength, ice and sweetness. The app works out the water, ice and milk in grams.
2. Follow the steps. The number on the right is what your scale should read after that step.
3. Taste it and pick the one thing that bothers you most. The app says whether to fix the coffee, water, ice or milk first.
4. Save it. Your next cup of that drink with the same bag starts from the adjusted amounts.

**Carry on from the shot you just pulled:** when the timer finishes, the app saves the shot and offers drinks to make with it. The coffee amount is already filled in, and you rate once, when you taste the finished cup.

> Sip the coffee on its own before mixing and you will know whether the problem is the coffee or the mix. Bean weight is only deducted in the ☕ Brew tab.

---

## 3. While brewing (Brew Assistant)

- Tap **▶ Start timer** when you start pouring. The app shows the next step with a **target weight** (e.g. "to 150 g").
- **Sound 🔔 / vibration 📳** alerts for each step (can be turned off), and the **screen stays on** while brewing.
- You can close the app mid-brew — the timer keeps correct time when you come back.
- When done, tap **✓ Finish**. The brew is saved straight away, and you choose to drink it as it is, make a drink with it, or rate it later.
- A cup you haven't rated shows a reminder in the ☕ Brew and 📖 Log tabs. Tap it to rate that cup (it shows inside the app, not as a phone notification).

---

## 4. Taste → get "Next time, try"

1. Give **1–5 stars** and pick taste **sour ↔ bitter** and body **thin ↔ strong** (~10 seconds).
2. Save → the app shows **"Next time, try (change just one thing)"**, e.g. grind finer, use more coffee, hotter water.
3. If it's great, tap **⭐ Save as the best recipe** for those beans.
4. If the shot went into a drink, you rate the whole cup once. The advice says whether to fix the shot or the mix first.

**Look back:** the 📖 Log tab lists plain coffee and drinks together. Open any cup to see it, edit it and read its advice.

> 💡 **Change one thing at a time** — the form highlights values that differ from last time (▲).

---

## 5. Quick log & brew again

- **Log without the timer:** 📖 Log → **+ Log a brew** (pre-filled from your last brew).
- **Brew again:** tap **🔁 Brew again** on any log card — all values are copied; change only what you want.
- **Search / filter** by beans, method, rating, or **Only ⭐ best recipes**.

---

## 6. See the big picture (📊 Insights)

- Number of brews, average rating, and trend (improving / declining).
- **Best recipe per bean** and **Rating over time** chart.
- **Brew Control Chart** (if you measure TDS). Every chart has **▦ View table** to see the numbers.

---

## 7. Your data (💾 button, top right)

| You want to | Do this |
|-------------|---------|
| **Back up** | **⬇️ Download backup file** (.json) → keep it in Google Drive / OneDrive. Reminder every 2 weeks (red dot on 💾). |
| **Back up to Google Drive** | **☁️ Back up to Drive** → sign in with your own Google account (see 7.1). |
| **Move to a new device** | Old device: download backup → New device: **Restore data** and choose that file. |
| **Analyze in Excel** | **Export CSV** → double-click to open in Excel (Thai text displays correctly). |
| **Use in Google Sheets** | Export CSV → Google Sheets: **File → Import → Upload**. |
| **Gear register / ERP** | **⚙️ Gear (.csv)** has separate `brand`, `model` and `catalog_id` columns → use it as an asset register or map it to material codes in an ERP (e.g. SAP). The brews file has `grinder_id` and `brewer_id` to join on, and `recipe_id` for the recipe used. |

> ⚠️ Restore **replaces** all data on that device — use **Back up current data first** before confirming.

### 7.1 Google Drive

> Shown only after the app owner has [set up Google](GOOGLE_DRIVE_SETUP.md). If you don't see it, file backups work as usual.

- **Files live in a `Brew Log` folder** in your own Drive; you can open or download them. The app only sees files it created.
- **New device:** 💾 → **Restore from Drive** → choose a backup → confirm. If that device has data without a copy, the app backs it up first.
- **Automatic backup** runs only while the app is open and online. Google signs you in for about 1 hour at a time; after that the app asks for one tap when there's new data (once a day at most). **Nothing can be backed up while the app is closed.**
- **Two devices:** each has its own files and never overwrites the other's, but the data is **not merged** — you use one or the other.
- The last 30 backups per device are kept; older ones go to Drive's trash.

---

## 8. FAQ

**How reliable is the reference catalog?**
Only values confirmed by a source are included (mostly the maker's own pages); anything unconfirmed is left blank.
Community-sourced values (e.g. the DF64 0–90 dial) carry a ⚠️ note. Specs can differ by revision or market — check your unit's manual.

**My model isn't in the catalog?**
Enter brand and model yourself; everything works as before (except the spec card and the maker's grind range).

**Where is my data stored? Is it private?**
**On your device.** Nothing is sent to an app server and there is no account — so back up regularly. If you turn on Google Drive, copies go only to your own Drive.

**Does it sync between devices?**
Not automatically (no cloud sync yet). Use Google Drive or a backup file + Restore to move data.

**Can data be lost?**
Yes, if you clear browser data, or use Safari on iPhone/iPad **without adding it to the Home Screen** and don't open it for a long time.
→ **Install the app and back up regularly.** Check status at 💾 → **Storage on this device**.

**How do I update?**
Automatic when you open the app online. If you don't see the new version, close the app and open it again.

**Change language / dark mode?**
Use 🌐 (language) and 🌓 (theme) at the top. "Auto" theme follows your device setting.
