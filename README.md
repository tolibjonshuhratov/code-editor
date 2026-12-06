<p align="center"><img src="website/assets/icon-256.png" width="110" alt="Code"></p>
<h1 align="center">Code</h1>
<p align="center">Tez, yengil va kuchli kod muharriri: Windows, macOS va Linux uchun</p>

![Code](website/assets/screenshot.png)

## Imkoniyatlar
- **Bir tugma bilan Run (F5):** Python, JavaScript, TypeScript, PHP, C, C++, Java, Go, Rust, Ruby, Dart, Kotlin, Lua, R, Bash va boshqalar. `input()` ham ishlaydi.
- **O'rnatilgan terminal:** bir nechta terminal, PowerShell, bash yoki zsh.
- **Aqlli autocomplete:** Python uchun Pyright (o'rnatilgan kutubxonalarni ham taniydi), JS/TS, HTML, CSS, Emmet (`!` va `ul>li*3`), har bir til uchun tayyor shablonlar.
- **Xatolarni ko'rsatish:** qizil chiziq va "Muammolar" paneli.
- **Live Server:** HTML faylni brauzerda ochadi va saqlaganda sahifani o'zi yangilaydi.
- **Kutubxonalar menejeri:** pip va npm. Kutubxona yetishmasa, Code o'zi o'rnatishni taklif qiladi.
- **Git:** commit, push, pull, branchlar, diff, clone.
- **Qidiruv:** barcha fayllardan qidirish va almashtirish, `Ctrl+P`, `Ctrl+Shift+P`.
- **Har bir fayl turi uchun o'z ikonkasi**, 4 ta mavzu, o'zbek va ingliz tilidagi interfeys.

---

## 🚀 GitHub'ga joylash: qadamma-qadam

### 1. Repozitoriy yarating
1. https://github.com/new sahifasiga kiring.
2. **Repository name:** `code-editor`
3. **Public** ni tanlang (GitHub Pages va Actions tekin bo'lishi uchun).
4. **Create repository** ni bosing.

### 2. Fayllarni yuklang
**A usul (oson, brauzer orqali):**
1. Zip faylni oching.
2. Repozitoriy sahifasida **"uploading an existing file"** havolasini bosing.
3. Papka ichidagi **hamma narsani** (`.github` papkasi bilan birga) sudrab olib keling.
   > ⚠️ `.github` papkasi yashirin bo'lishi mumkin. Windows'da: *View → Hidden items*. Mac'da: `Cmd + Shift + .`
4. **Commit changes** ni bosing.

**B usul (Git bilan):**
```bash
cd code-editor
git init -b main
git add .
git commit -m "Code 1.0"
git remote add origin https://github.com/FOYDALANUVCHI_NOMINGIZ/code-editor.git
git push -u origin main
```

### 3. Saytni yoqing (GitHub Pages)
1. Repozitoriyda **Settings → Pages** bo'limiga o'ting.
2. **Source** ro'yxatidan **GitHub Actions** ni tanlang.
3. **Actions** tabida "Website" ishi tugashini kuting (1–2 daqiqa).
4. Sayt manzili: `https://FOYDALANUVCHI_NOMINGIZ.github.io/code-editor/`

### 4. Dasturni yig'ing (.exe, .dmg)
1. **Actions** tabiga o'ting → chapdan **Release** ni tanlang → **Run workflow** → **Run workflow**.
2. 15–25 daqiqa kuting. GitHub tekin serverlarda hamma versiyalarni o'zi yig'adi:
   - `Code-Setup-x64.exe`: Windows 64-bit
   - `Code-Setup-ia32.exe`: Windows 32-bit
   - `Code-mac-arm64.dmg`: Mac Apple Silicon (M1/M2/M3/M4)
   - `Code-mac-x64.dmg`: Mac Intel
   - `Code-linux-x64.AppImage` / `.deb`: Linux
3. Tayyor fayllar **Releases** bo'limida paydo bo'ladi. Saytdagi tugmalar ularni avtomatik yuklab beradi.

**Yangi versiya chiqarish:** `package.json` dagi versiyani o'zgartiring, keyin:
```bash
git tag v1.0.1
git push origin v1.0.1
```

---

## 💻 Kompyuterda ishga tushirish (dasturchilar uchun)
[Node.js](https://nodejs.org/) (20 yoki yangiroq) kerak.
```bash
npm install
npm start
```

## ⚠️ Muhim eslatmalar
- **Imzo:** dastur raqamli imzosiz, shuning uchun Windows'da "Windows protected your PC" chiqadi (*More info → Run anyway*). Mac'da esa *System Settings → Privacy & Security → Open Anyway* qilish kerak. Bu ogohlantirishlarni yo'qotish pullik: Apple yiliga $99, Windows sertifikati yiliga ~$100–300.
- **32-bit Windows:** terminal oddiy rejimda ishlaydi (kodni ishga tushirish va natijani ko'rish ishlaydi, lekin rangli interaktiv terminal faqat 64-bit versiyada bor).
- **Tillar:** kodni ishga tushirish uchun kompyuterda o'sha til o'rnatilgan bo'lishi kerak (Python, Node.js va boshqalar). O'rnatilmagan bo'lsa, Code yuklab olish havolasini o'zi ko'rsatadi.

## Fayllar tuzilishi
```
main.js              Electron asosiy jarayoni (fayllar, terminal, Git, Live Server, Pyright)
preload.js           Xavfsiz ko'prik
renderer/            Interfeys (HTML, CSS, JS)
  js/editor.js       Monaco muharriri, tablar
  js/terminal.js     Terminal va Run
  js/lsp.js          Python autocomplete (Pyright)
  js/languages.js    Tillar va run buyruqlari
build/icon.png       Dastur ikonkasi
website/             Yuklab olish sayti
.github/workflows/   Avtomatik yig'ish va sayt
```

## Litsenziya
MIT
