<p align="center">
  <img src="https://raw.githubusercontent.com/linux-krd/Gela/refs/heads/main/renderer/icons/logo.png" alt="کورد لینوکس (قەزوان)" width="320">
</p>
<p align="center">

# گەڵا · Gela · گەڵا

[کوردی](#کوردی) · [فارسی](#فارسی) · [English](#english)
</p>

![](https://github.com/linux-krd/Gela/blob/main/build/icons/Screenshot%20From%202026-12-16%2018-40-44.png)
---

## کوردی

**گەڵا (Gela)** کتێبخوێنێکە بۆ خوێندن و بەڕێوەبردنی پەڕتووکەکان بە شێوەی PDF، تایبەت بە دێبیان و ئوبونتو. بەرهەمی [کوردلینوکس](https://www.linux.krd).

### تایبەتمەندییەکان

- کتێبخانە: بەرگ، گەڕان، ڕیزکردن، ڕەفە، دڵخواز، هەڵواسین و هەڵبژاردنی چەندانە
- خوێندنەوە: سکڕۆڵی بەردەوام یان سلاید، یەک یان دوو لاپەڕە، گەورەکردن، ڕاست بۆ چەپ و چەپ بۆ ڕاست
- دۆخی شەو بۆ لاپەڕەی PDF
- تێبینی و نیشانە بۆ هەر لاپەڕەیەک
- ئامار: هێڵکاریی هێڵی و ستوونی، ڕۆژە بەدوایەکەکان و نەخشەی چالاکی
- زمانەکان: کوردی (سۆرانی)، فارسی و ئینگلیزی
- ڕۆژژمێرەکان: جەلالی، هەتاوی و زایینی
- هێنانی پەڕگە، بوخچە، بەستەری URL و بوخچەی هێنانی خۆکار

### دامەزراندن

```bash
sudo apt install ./pdf-study-reader_*_amd64.deb
```

دوای دامەزراندن لە پێڕستی بەرنامەکان یان بە فەرمانی `gela` بیکەرەوە.

### دروستکردن لە سەرچاوە

```bash
npm install
npm start            # کارپێکردن
npm run build:deb    # دروستکردنی بنکەی deb لە dist/
```

داتاکان لە `~/.config/PDF Study Reader/library-data.json` هەڵدەگیرێن.

---

## فارسی

**گەڵا (Gela)** برنامه‌ای برای خواندن و مدیریت کتاب‌های PDF برای دبیان و اوبونتو است. ساخته‌ی [کوردلینوکس](https://www.linux.krd).

### امکانات

- کتابخانه: جلد، جستجو، مرتب‌سازی، قفسه، علاقه‌مندی، سنجاق و انتخاب چندگانه
- خواندن: اسکرول پیوسته یا اسلاید، تک‌صفحه یا دوصفحه، بزرگنمایی، راست‌به‌چپ و چپ‌به‌راست
- حالت شب برای صفحه‌ی PDF
- یادداشت و نشانک برای هر صفحه
- آمار: نمودار خطی و میله‌ای، روزهای متوالی و جدول فعالیت
- زبان‌ها: کوردی (سورانی)، فارسی و انگلیسی
- تقویم‌ها: جلالی، هەتاوی و میلادی
- وارد کردن فایل، پوشه، نشانی URL و پوشه‌ی واردات خودکار

### نصب

```bash
sudo apt install ./pdf-study-reader_*_amd64.deb
```

بعد از نصب، برنامه را از منوی برنامه‌ها یا با دستور `gela` اجرا کنید.

### ساخت از روی سورس

```bash
npm install
npm start            # اجرا
npm run build:deb    # ساخت بسته‌ی deb در پوشه‌ی dist/
```

داده‌ها در `~/.config/PDF Study Reader/library-data.json` ذخیره می‌شوند.

---

## English

**Gela** is a PDF reader and library manager for Debian and Ubuntu, made by [Linux Kurd](https://www.linux.krd).

### Features

- Library: covers, search, sorting, shelves, favorites, pinning and multi-select
- Reading: continuous scroll or slide mode, single or two pages, zoom, right-to-left and left-to-right
- Night mode for PDF pages
- Notes and bookmarks for every page
- Statistics: line and bar charts, day streak and an activity heatmap
- Languages: Kurdish (Sorani), Persian and English
- Calendars: Jalali, Hetawi and Gregorian
- Import files, folders, URLs, or watch an auto-import folder

### Install

```bash
sudo apt install ./pdf-study-reader_*_amd64.deb
```

Then launch it from the applications menu or run `gela`.

### Build from source

```bash
npm install
npm start            # run
npm run build:deb    # build the .deb into dist/
```

Library data is stored in `~/.config/PDF Study Reader/library-data.json`.
