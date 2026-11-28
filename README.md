# Shokirjon Ismoilov: portfolio

Bir sahifali, uch tilli (UZ, RU, EN) portfolio sayt. Hamma matn `content.json` faylida, tahrirlash uchun parolli `/admin` sahifa bor.

## Loyiha tuzilishi

| Fayl | Vazifasi |
| --- | --- |
| `index.html` | Sayt (dizayn va ishlash mantiqi) |
| `content.json` | Barcha matnlar, ish joylari, maqolalar, havolalar, aloqa ma'lumotlari |
| `assets/photo.webp` | Portret rasm |
| `admin/index.html` | Tahrirlash paneli (`/admin`) |
| `api/save.js` | Saqlash funksiyasi: o'zgarishni GitHub'ga yozadi, Vercel saytni yangilaydi |
| `vercel.json` | Xavfsizlik sarlavhalari va `/admin` yo'li |

## Joylashtirish (Vercel)

1. **GitHub.** Bu loyiha GitHub'dagi repoga yuklangan bo'lishi kerak. Vercel shu repodan o'qiydi va har o'zgarishda saytni qayta quradi.
2. **Vercel'ga ulash.** vercel.com ga GitHub hisobingiz bilan kiring, **Add New > Project** bosing, reponi tanlang, **Framework Preset: Other** qoldiring, **Deploy** bosing. Qurish buyrug'i kerak emas.
3. **GitHub token yarating** (admin panel saqlashi uchun).
   GitHub > Settings > Developer settings > Personal access tokens > **Fine-grained tokens** > Generate new token.
   - Repository access: **Only select repositories**, faqat shu repo.
   - Permissions > Repository permissions > **Contents: Read and write**.
   - Tokenni nusxalang (faqat bir marta ko'rsatiladi).
4. **Vercel'da maxfiy qiymatlar.** Project > Settings > Environment Variables:

   | Nomi | Qiymati |
   | --- | --- |
   | `ADMIN_PASSWORD` | O'zingiz o'ylab topgan uzun parol (kamida 12 belgi) |
   | `GITHUB_TOKEN` | 3-qadamdagi token |
   | `GITHUB_REPO` | `egasi/repo-nomi`, masalan `ismoilovshokirjon088-hue/portfolio` |
   | `GITHUB_BRANCH` | Ixtiyoriy. Standart: `main` |

   Qiymatlarni kiritgach **Deployments > Redeploy** bosing.
5. **Tekshirish.** `https://sizning-sayt.vercel.app/admin` ni oching, parolni kiriting.

Parol va token faqat Vercel'da saqlanadi. Ularni hech qachon repoga yozmang.

## Admin paneldan foydalanish

- **Aloqa:** email, telefon, Telegram, LinkedIn.
- **Matnlar:** Haqida bo'limi, sarlavhalar, tugmalar, yozilib turuvchi qatorlar (uch tilda).
- **Ta'lim, Tajriba, Dasturlar, Loyihalar, Maqolalar, Mukofotlar, Tillar:** yozuvlarni qo'shish, tartibini o'zgartirish, nusxalash, o'chirish. `Havola` maydoniga manzil qo'yilsa, saytda tugma yoki bosiladigan sarlavha paydo bo'ladi.
- **Rasm:** yangi rasm yuklash. Brauzer uni 3:4 nisbatga kesib, siqib yuboradi.
- **JSON:** butun `content.json` ni qo'lda tahrirlash (ilg'or rejim).
- **Saqlash** (yoki Ctrl+S) GitHub'ga yozadi. Vercel taxminan 1 daqiqada saytni yangilaydi.

Admin ishlamasa ham kontentni GitHub'ning o'zida `content.json` ni tahrirlab o'zgartirish mumkin.

## Mahalliy ko'rish

`content.json` fayli `fetch` orqali yuklanadi, shuning uchun `index.html` ni ikki marta bosib ochmang. Oddiy server ishga tushiring:

```
npx serve .
```

Admin panelni mahalliy sinash uchun `npx vercel dev` kerak (Vercel hisobi talab qilinadi).

## Xavfsizlik

- Parol noto'g'ri bo'lsa, 700 ms kechikish bor; bir IP uchun 8 ta xatodan keyin 10 daqiqa to'xtatiladi.
- Server saqlanayotgan ma'lumotni tekshiradi: faqat `http(s)` havolalar, to'g'ri tuzilma, o'lcham chegarasi.
- `/admin` va `/api/` qidiruv tizimlaridan yashirilgan (`robots.txt`, `noindex`).
- Kontent xavfsizlik siyosati (CSP) tashqi skriptlarni bloklaydi.
