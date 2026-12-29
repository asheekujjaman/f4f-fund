# F4F Funding Group Portal — Step-by-Step Setup Guide

Ei guide follow korle **10 minute**-er moddhe tomar website **GitHub Pages + Firebase (100% Free)**-e live hoye jabe.
Code-er kothao kono username, password, ba group-er hisab lekha nai — shob data Firebase-e encrypted login o security rules diye protected thakbe.

---

## Step 1: Firebase Free Setup (Ekbar-i korte hobe, ~5 min)

1. Browser-e jao: https://console.firebase.google.com (tomar Gmail diye sign in koro).
2. **Create a project** (ba **Add project**) click koro:
   - Project name dao: `f4f-fund` (ba tomar pochonder naam).
   - Google Analytics **Off** kore **Create project** dao (free Spark plan, kono credit card lagbe na).
3. **Authentication चालू koro:**
   - Bam pashe **Build → Authentication → Get started** click koro.
   - **Sign-in method** tab → **Email/Password** click koro → prothom switch (**Enable**) ON kore **Save** dao.
   - **Users** tab → **Add user** click koro → shudhu **tomar nijer Super Admin account** create koro:
     - Email: `<tomar_username>@f4f.app` (jemon `ashik@f4f.app` — login korar somoy shudhu `ashik` likhlei hobe, `@f4f.app` likhte hobe na!)
     - Password: tomar strong password (kompokkhe 8–12 character).
     - *(Baki 6 jon bondhur login account tumi website thekei 1-click e khule dite parba!)*
4. **Firestore Database o Security Rules set koro:**
   - Bam pashe **Build → Firestore Database → Create database** click koro.
   - Location select koro (jemon `asia-south1` Mumbai ba default) → **Next** → **Start in production mode** → **Create**.
   - Database create hole upore **Rules** tab-e click koro.
   - Ei project-er [`firestore.rules`](./firestore.rules) file-er puro text copy kore Firebase Rules box-e paste koro ebong **Publish** চাপো.
5. **Firebase Config copy koro:**
   - Bam upore ⚙️ (**Project Overview-er pashe gear icon**) → **Project settings** click koro.
   - Niche scroll kore **Your apps** section-e `</>` (**Web**) icon-e click koro.
   - App nickname dao `f4f-web` (*Firebase Hosting tick dewar dorkar nai*) → **Register app**.
   - Screen-e `const firebaseConfig = { ... }` dekha jabe. Oikhan theke `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId` copy kore ei folder-er **`src/firebase-config.ts`** file-e paste kore save koro.

---

## Step 2: Live Website & Future Updates (~1 min)

Repository already GitHub-e push kora hoye gese: **https://github.com/asheekujjaman/f4f-fund**
- Live URL: **https://asheekujjaman.github.io/f4f-fund/**
- Jodi prothombar link-e `404` dekhay, tahole GitHub repo-r **Settings → Pages** e giye **Branch: `gh-pages` / `/ (root)`** select kore **Save** dao (~1 minute-ei live hoye jabe).
- Step 1 theke `firebaseConfig` copy kore `src/firebase-config.ts`-e paste korar por VS Code theke (ba sorasori GitHub website-e `src/firebase-config.ts` edit kore Commit korle) GitHub Actions automatic build kore live website update kore dibe!

---

## Step 3: Prothom Login, Purono Excel Import & 7 User Setup (~2 min)

1. Live website-e giye tomar username (jemon `ashik`) o password diye **Sign In** koro.
2. Prothombar **Activate Super Admin** button ashbe — ekbar click korlei tomar account permanent **Super Admin** hisebe lock hoye jabe.
3. **Purono Excel Import:**
   - Bam menu theke **Excel Backup** page-e jao → **Choose .xlsx File to Preview** click kore tomar ager F4F Excel file select koro.
   - Preview-te shob hisab (`Total Capital`, `Savings`, `Net Revenue`, `Bank`, `Cash In Hand`, `Separate Late Fee`) dekhe **Confirm & Save to Database** click koro — shob purono data sathe sathe chole ashbe!
4. **7 Joner Login Create:**
   - **Members** page-e jao → prottek active member-er pashe **Login Setup** button-e click kore password set kore dao.
   - Bondhuder shudhu website link, tader short username (jemon `noman`, `polash`, `forid`...) ar password diye dao — tara sign in kore shudhu **Read-only** hisab dekhte parbe.
5. **Yearly Accountant Assign / Change:**
   - **Admin & Roles** page-e giye dropdown theke jekono active member-ke **Accountant** select kore **Start Date** diye save koro.
   - Se shudhu oi Start Date ba tar porer tarikh-er entry add/edit korte parbe; ager shob hisab lock thakbe. Bochor sheshe (ba jekono somoy) onno jon-ke select korle ager joner edit access automatic bondho hoye jabe!

---

## Password Reset Korte Hole
Free plan-e onner password reset korte hole:
1. Firebase Console → **Authentication → Users** e jao.
2. Oi member-er row-er ডান পাশে `⋮` menu → **Reset password** ba **Delete account** dao.
3. Delete korle website-er **Members → Login Setup** theke eki username diye notun password set kore dao (hisab member ID-er sathe jukto, tai kono data harabe na).
