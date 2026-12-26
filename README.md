# MachLog — ระบบติดตามและซ่อมบำรุงเครื่องจักร

เว็บแอปพลิเคชันสำหรับโรงงาน ใช้ลงบันทึกรายงานการทำงานของเครื่องจักรในแต่ละกะ ตรวจติดตามสถานะเครื่อง แจ้งเตือนรอบซ่อมบำรุง (PM) และดูแดชบอร์ดสรุปประสิทธิภาพการผลิตแบบเรียลไทม์

## ฟีเจอร์หลัก

- **ทะเบียนเครื่องจักร** — เพิ่ม แก้ไข ลบเครื่องจักร (ลบพร้อมประวัติที่เกี่ยวข้อง) กำหนดเกณฑ์ PM ชั่วโมงสะสม เกณฑ์อุณหภูมิ และเกณฑ์ความสั่นสะเทือน
- **บันทึกรายงานรายกะ** — บันทึกชั่วโมงเดินเครื่อง ชั่วโมงหยุดซ่อม ยอดผลิต ของเสีย อุณหภูมิ ความสั่นสะเทือน และหมายเหตุ ระบบจะอัปเดตชั่วโมงสะสมและสถานะเครื่องให้เอง
- **แจ้งเตือนซ่อมบำรุงอัตโนมัติ** — สร้างใบแจ้งซ่อมทันทีเมื่อเครื่องหยุดซ่อมฉุกเฉิน, ค่าตรวจวัดเกินเกณฑ์ หรือชั่วโมงสะสมถึง 90% ของรอบ PM
- **แดชบอร์ดวิเคราะห์** — กราฟชั่วโมงเดินเครื่อง/หยุดซ่อมรายวัน, สัดส่วนสถานะเครื่อง, ความคืบหน้า PM, แนวโน้มอุณหภูมิและความสั่นสะเทือน, KPI อัตราพร้อมใช้งานและอัตราของเสีย
- **ส่งออกรายงาน CSV** — ดาวน์โหลดบันทึกการทำงานที่กรองแล้ว รองรับภาษาไทยใน Microsoft Excel
- **ทีมงานและสิทธิ์การใช้งาน** — สร้างได้หลายทีมต่อผู้ใช้ เชิญสมาชิกด้วยอีเมล และกำหนดบทบาท `admin` (ผู้ดูแล: จัดการทีม/เชิญ/ลบเครื่องจักร), `editor` (ผู้แก้ไข: เพิ่ม/แก้ไขเครื่องจักร บันทึกงาน และแจ้งซ่อม) หรือ `viewer` (ผู้ดู: อ่านข้อมูลอย่างเดียว)
- **ระบบหลังบ้านสำหรับผู้ดูแลระบบสูงสุด (Super Admin Console)** — ดูรายละเอียด แก้ไข และลบข้อมูลทุกทีม/ทุกสายงานและทุกการใช้งานแบบเรียลไทม์: ภาพรวมรายทีม, รายชื่อผู้ใช้และสิทธิ์, คำเชิญสมาชิก, เครื่องจักร, บันทึกการทำงาน (ส่งออก CSV ได้), ใบแจ้งซ่อม และกิจกรรมล่าสุดทั้งหมด พร้อมแต่งตั้ง/ยกเลิกสิทธิ์ Super Admin ได้จากหน้าเว็บ
- **โหมดสาธิต (Demo)** — ทดลองใช้งานครบทุกฟังก์ชันทันทีโดยไม่ต้องเข้าสู่ระบบ ข้อมูลเก็บใน `localStorage` ของเบราว์เซอร์

## เทคโนโลยีที่ใช้

| ส่วน | เทคโนโลยี |
| --- | --- |
| Frontend | React 19, TypeScript 7, Vite 8 |
| Styling | Tailwind CSS 4 |
| กราฟ | Recharts 3 |
| ไอคอน | lucide-react |
| ฐานข้อมูลและ로그인 | Firebase 13 (Cloud Firestore + Google Sign-In) |

## ความต้องการของระบบ

- [Bun](https://bun.sh/) 1.3 ขึ้นไป (แนะนำ) หรือ npm กับ Node.js 22 ขึ้นไป
- บัญชี Firebase และโปรเจกต์ Firebase (จำเป็นเฉพาะเมื่อใช้โหมดเชื่อมต่อคลาวด์)
- Firebase CLI (`npm install -g firebase-tools`) สำหรับ deploy Firestore rules

## ติดตั้ง dependencies

```bash
cd Machine-main
bun install
```

ถ้าใช้ npm แทน bun ให้รัน `npm install` (ไม่มี `package-lock.json` ในโปรเจกต์)

> หมายเหตุ: ไฟล์ `bun.lock` ใช้รูปแบบของ bun 1.3 ถ้า bun เวอร์ชันเก่ากว่าอ่าน lockfile ไม่ได้ ให้รัน `bun install --no-frozen-lockfile` แล้ว bun จะสร้าง lockfile ใหม่ให้

## วิธีรันโปรเจกต์

### โหมดพัฒนา (Development)

```bash
bun run dev
```

เปิดเบราว์เซอร์ที่ `http://localhost:3000` (Vite ตั้งค่าให้ฟังทุกอินเทอร์เฟซที่พอร์ต 3000 แล้ว)

ถ้าต้องการรันบนพอร์ตหรือโฮสต์อื่น:

```bash
bunx vite --port 5173 --host 0.0.0.0
```

### ตรวจสอบ TypeScript

```bash
bun run lint
```

### Build สำหรับใช้งานจริง (Production)

```bash
bun run build
```

ไฟล์ผลลัพธ์จะอยู่ในโฟลเดอร์ `dist/` (มีสคริปต์ copy รูปภาพใน `src/assets` ไปไว้ที่ `dist/src/assets` ให้อัตโนมัติ)

ทดลองเปิดไฟล์ build:

```bash
bun run preview
```

### ล้างไฟล์ build

```bash
bun run clean
```

## เริ่มใช้งานครั้งแรก

1. เปิดแอปที่ `http://localhost:3000`
2. เลือกวิธีใดวิธีหนึ่ง
   - **โหมดสาธิต** — กด "โหมดสาธิต (ไม่ต้องเข้าสู่ระบบ)" ระบบจะโหลดข้อมูลตัวอย่าง 6 เครื่อง 30 บันทึก และ 4 ใบแจ้งซ่อมให้ทันที ข้อมูลเก็บในเบราว์เซอร์นั้น ออกจากโหมดสาธิตได้ที่ปุ่มด้านล่างซ้าย
   - **โหมดคลาวด์** — กด "เข้าสู่ระบบด้วย Google" ต้องตั้งค่า Firebase ให้ครบตามหัวข้อถัดไปก่อน
   - **โหมดผู้ดูแลระบบ (Admin)** — กดปุ่ม **"เข้าสู่ระบบด้วย Admin"** ในกล่อง "สำหรับผู้ดูแลระบบ" แล้วกรอกชื่อผู้ใช้ `Admin` กับรหัสผ่านที่ตั้งไว้ (ระบบแปลงเป็นบัญชี `admin@machlog.local` ซึ่งเปิดใช้ Email/Password ใน Firebase Authentication) เมื่อเข้าแล้วจะเห็นเมนู **"ระบบหลังบ้าน"** — ส่วนบัญชีทั่วไปที่เข้าสู่ระบบด้วย Google หรือโหมดสาธิตจะไม่มีเมนูและหน้า Admin เลย

## เผยแพร่ขึ้น GitHub Pages

โปรเจกต์นี้มี GitHub Actions workflow (`.github/workflows/deploy.yml`) ที่ build และ deploy ขึ้น GitHub Pages ให้อัตโนมัติทุกครั้งที่ push ขึ้น branch `main`

- URL ของเว็บแอป: <https://n8ndata.github.io/Machine/>
- Repository: <https://github.com/n8ndata/Machine>

### ตั้งค่า GitHub Pages ครั้งแรก

1. ไปที่ repository บน GitHub → **Settings → Pages**
2. ที่หัวข้อ **Build and deployment** เลือก **Source: GitHub Actions**
3. ไปที่ **Actions** แล้วเลือก workflow **Deploy to GitHub Pages** กด **Run workflow** (หรือ push ไฟล์ขึ้น branch `main`)

### หลักการทำงานของ workflow

1. ติดตั้ง dependencies ด้วย Bun (`bun install`)
2. ตรวจ TypeScript (`bun run lint`)
3. ตั้งค่า `VITE_BASE` เป็น `/<ชื่อ repo>/` (ถ้าชื่อ repo ลงท้ายด้วย `.github.io` จะใช้ `/`) แล้วรัน `bun run build`
4. อัปโหลดโฟลเดอร์ `dist/` และ deploy ขึ้น GitHub Pages

ไฟล์ `vite.config.ts` อ่านค่า base จากตัวแปร `VITE_BASE` และรูปภาพใน `src/lib/constants.ts` ใช้ `import.meta.env.BASE_URL` นำหน้า ภาพและไฟล์ JavaScript/CSS จึงโหลดได้ถูกต้องเมื่อเว็บอยู่ใต้ path เช่น `/Machine/`

### ทดสอบ build แบบ GitHub Pages ในเครื่อง

```bash
VITE_BASE=/Machine/ bun run build
bunx vite preview --port 4173 --host 0.0.0.0
```

แล้วเปิด `http://localhost:4173/Machine/`

### เพิ่มโดเมน GitHub Pages ใน Firebase (สำหรับโหมดคลาวด์)

หลัง deploy แล้ว ถ้าต้องการใช้ Google Sign-In บนเว็บจริง ต้องเพิ่มโดเมนดังนี้ใน **Firebase Console → Authentication → Settings → Authorized domains**:

- `n8ndata.github.io`

และเพิ่ม origin ต่อไปนี้ใน **Google Cloud Console → APIs & Services → Credentials → OAuth 2.0 Client ID (Web application)**:

- `https://n8ndata.github.io`

> โหมดสาธิต (Demo) ใช้งานบน GitHub Pages ได้ทันทีโดยไม่ต้องตั้งค่า Firebase เพราะข้อมูลเก็บใน `localStorage` ของเบราว์เซอร์

## ตั้งค่า Firebase

### 1. สร้างโปรเจกต์ Firebase

1. เข้า [Firebase Console](https://console.firebase.google.com/) แล้วกด **Add project**
2. ตั้งชื่อโปรเจกต์และสร้างให้เสร็จ

### 2. เปิดใช้ Cloud Firestore

1. ไปที่ **Build → Firestore Database → Create database**
2. เลือกโหมด **Production mode** (ค่าเริ่มต้นจะปฏิเสธทุกคำขอ ปลอดภัยกว่า)
3. เลือก region แล้วกด **Create**
4. จด **Database ID** ไว้ ระบบใช้ชื่อ database นี้ใน `firestoreDatabaseId`
   - ถ้าใช้ database ค่าเริ่มต้น ให้ใส่ `(default)`
   - ถ้าใช้ Named database (เช่น `ai-studio-xxxx`) ให้คัดลอก ID จากหน้า Firestore Database

### 3. เปิดใช้ Google Sign-In

1. ไปที่ **Build → Authentication → Get started**
2. ในแท็บ **Sign-in method** กด **Add new provider → Google** แล้วเปิดใช้
3. ตั้งค่า **Support email** และกด **Save**

### 4. เพิ่ม Authorized domains (โดเมนที่อนุญาตให้เข้าสู่ระบบ)

1. ไปที่ **Authentication → Settings → Authorized domains**
2. เพิ่มโดเมนต่อไปนี้
   - `localhost` (มีให้อยู่แล้ว ใช้สำหรับ `http://localhost:3000`)
   - โดเมนจริงของคุณ เช่น `machlog.example.com`
   - โดเมนพรืวิวหรือโดเมนชั่วคราว ถ้าจะเปิดแอปผ่าน URL นั้น เช่น `xxx.freebuff.site` หรือ `xxx.agent37.app`
3. ถ้าไม่ได้เพิ่มโดเมน ระบบจะแสดงข้อผิดพลาด `auth/unauthorized-domain` หรือหน้า Google ปฏิเสธคำขอ

> ถ้าใช้ Google Identity Services (ฟีเจอร์ที่ใช้ `oAuthClientId`) ต้องเพิ่มโดเมนเดียวกันใน **Additional origins** ของ OAuth Client ID ด้วย: ไปที่ [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials) เลือก OAuth 2.0 Client ID ชนิด Web application แล้วเพิ่ม origin เช่น `http://localhost:3000` และโดเมนจริง

### 5. สร้าง Web App และกรอกไฟล์ตั้งค่า

1. ไปที่ **Project settings (ไอคอนเฟือง) → General → Your apps**
2. ถ้ายังไม่มีเว็บแอป กด **Add app → Web** ตั้งชื่อแล้วกด Register
3. คัดลอกค่า config แล้วแก้ไฟล์ `firebase-applet-config.json` ที่ root ของโปรเจกต์

```json
{
  "projectId": "your-project-id",
  "appId": "1:1234567890:web:abcdef123456",
  "apiKey": "AIzaSy...",
  "authDomain": "your-project-id.firebaseapp.com",
  "firestoreDatabaseId": "(default)",
  "storageBucket": "your-project-id.firebasestorage.app",
  "messagingSenderId": "1234567890",
  "measurementId": "",
  "oAuthClientId": "1234567890-xxxx.apps.googleusercontent.com",
  "recaptchaSiteKey": ""
}
```

คำอธิบายฟิลด์

| ฟิลด์ | ความหมาย |
| --- | --- |
| `projectId` | Project ID ของ Firebase |
| `appId` | App ID ของเว็บแอป |
| `apiKey` | Web API Key (ใช้ระบุโปรเจกต์ ไม่ใช่รหัสลับของเซิร์ฟเวอร์) |
| `authDomain` | โดเมนของ Firebase Auth เช่น `<projectId>.firebaseapp.com` |
| `firestoreDatabaseId` | ID ของ Firestore database (`(default)` หรือ Named database) |
| `storageBucket` | Bucket ของโปรเจกต์ (ไม่ได้ใช้ในแอปนี้ แต่ใส่ไว้ให้ครบ) |
| `messagingSenderId` | Sender ID สำหรับ Cloud Messaging (ไม่ได้ใช้ในแอปนี้) |
| `oAuthClientId` | OAuth 2.0 Client ID ชนิด Web ใช้กับ Google Identity Services (ถ้าเว้นว่าง ระบบจะใช้ Firebase Popup แทน) |
| `recaptchaSiteKey` | ไม่ได้ใช้ในแอปนี้ เว้นว่างได้ |

### 6. ตรวจสอบว่าเปิดใช้ Identity Toolkit API แล้ว

Google Identity Services และ Firebase Auth ต้องใช้ **Identity Toolkit API** ของโปรเจกต์ ถ้าเจอข้อผิดพลาดเรื่อง API ให้เปิดที่ [Google Cloud Console → APIs & Services → Library](https://console.cloud.google.com/apis/library/identitytoolkit.googleapis.com) แล้วกด **Enable**

### 7. Deploy Firestore Security Rules

ไฟล์ `firestore.rules` ในโปรเจกต์นี้ป้องกันข้อมูลแยกตาม **ทีม** สมาชิกในทีมเท่านั้นที่อ่านข้อมูลของทีมได้ และเฉพาะ `admin`/`editor` ที่แก้ไขได้ โดยทุกคำขอต้องมาจากบัญชีที่อีเมลยืนยันแล้ว และตรวจสอบทุกฟิลด์ของเอกสาร

**วิธีที่ 1: ผ่าน Firebase CLI (แนะนำ)**

โปรเจกต์มีไฟล์ `firebase.json` และ `.firebaserc` ตั้งค่าโปรเจกต์ `gen-lang-client-0356958645` กับ Named database `ai-studio-8e6d141f-0fe1-4b6b-8881-64000b9a9a08` ไว้แล้ว ถ้าใช้โปรเจกต์/database อื่นให้แก้สองไฟล์นี้ก่อน

```bash
firebase login
firebase deploy --only firestore:rules
```

**วิธีที่ 2: ผ่าน Firebase Console**

1. ไปที่ **Firestore Database → Rules**
2. คัดลอกเนื้อหาทั้งหมดจากไฟล์ `firestore.rules` ไปวางแทนเนื้อหาเดิม
3. กด **Publish**

> **สำคัญ:** ต้อง deploy `firestore.rules` ล่าสุดทุกครั้งหลังแก้ rules หรืออัปเดตโค้ดในส่วนทีมงาน/ระบบหลังบ้าน ถ้าใช้ rules เวอร์ชันเก่าที่ไม่มี `teamId`/`team_members`/`super_admins` ระบบคลาวด์จะขึ้น `PERMISSION_DENIED` และใช้งานไม่ได้

**ตรวจ rules อัตโนมัติ (ไม่บังคับ)**

โปรเจกต์มีปลั๊กอิน ESLint สำหรับ Firestore rules (`@firebase/eslint-plugin-security-rules`) และไฟล์ `eslint.config.js` ไว้แล้ว รันได้ด้วย:

```bash
bunx eslint firestore.rules
```

### 8. ทดสอบการเชื่อมต่อ

1. รัน `bun run dev`
2. กด "เข้าสู่ระบบด้วย Google" และเลือกบัญชี
3. ครั้งแรกที่เข้าใช้งาน แอปจะสร้างเอกสาร `users/{uid}` และสร้างทีมเริ่มต้นพร้อมสิทธิ์ `admin` ให้อัตโนมัติ (ไม่ต้องสร้างเอง)
4. แดชบอร์ดจะว่างเพราะยังไม่มีข้อมูล กด **"โหลดข้อมูลตัวอย่าง (6 เครื่อง)"** เพื่อลองใช้งาน หรือกดเพิ่มเครื่องจักรเอง
5. ชวนสมาชิกคนอื่นได้ที่ปุ่ม **จัดการทีม** ด้านซ้ายล่าง (ใส่ Gmail ของผู้ที่จะเชิญ) ผู้ถูกเชิญเข้าสู่ระบบแล้วกดยอมรับคำเชิญในหน้าเดียวกัน

ถ้าพบข้อความ error ในหน้าเว็บ ให้เปิด Console ของเบราว์เซอร์ (F12) ดูรายละเอียด `Firestore Error:` ซึ่งระบุ operation และ path ที่ถูกปฏิเสธ

### ระบบหลังบ้าน (Super Admin Console)

ผู้ใช้ที่มีเอกสาร `super_admins/{uid}` ของตัวเองจะเป็น **Super Admin** และมองเห็นเมนู **"ระบบหลังบ้าน"** ในแถบด้านข้าง (โหมดคลาวด์เท่านั้น) โดยผู้ดูแลระบบเข้าสู่ระบบผ่านปุ่มแยก **"เข้าสู่ระบบด้วย Admin"** ที่หน้า Login (บัญชี `Admin` / `admin@machlog.local` เปิดใช้ Email/Password) — บัญชี Google ทั่วไปและโหมดสาธิตจะไม่เห็นเมนูหรือหน้า Admin ภายในประกอบด้วยแท็บ:

- **ภาพรวม** — KPI ทั้งระบบ, สรุปข้อมูลรายทีม/สายงาน, สถานะเครื่องจักรและใบแจ้งซ่อม, กิจกรรมล่าสุด (คลิกแถวทีมเพื่อดูรายละเอียดทีมนั้น)
- **สายงาน / ทีม** — รายชื่อทีม เจ้าของทีม สมาชิก บทบาท และคำเชิญทั้งหมด (คลิกเพื่อดูรายละเอียดทุกฟิลด์) พร้อม **แก้ไขชื่อทีม, แก้ไขบทบาท/สถานะสมาชิกและคำเชิญ, ลบสมาชิก/คำเชิญ และลบทีมพร้อมข้อมูลทั้งหมดในทีม**
- **ผู้ใช้งาน** — โปรไฟล์ทั้งหมด ทีม/บทบาทที่สังกัด พร้อม **แก้ไขชื่อที่แสดง/อีเมลโปรไฟล์, ลบโปรไฟล์ผู้ใช้** (ยกเว้นตัวเอง) และปุ่มแต่งตั้ง/ยกเลิกสิทธิ์ Super Admin
- **เครื่องจักร / บันทึกการทำงาน / ใบแจ้งซ่อม** — ข้อมูลทุกทีมรวมกัน กรองตามทีม/สถานะ ค้นหา ดูรายละเอียดทุกฟิลด์ **แก้ไขและลบได้ทุกฟิลด์** (ลบเครื่องจักรจะลบบันทึก/ใบแจ้งซ่อมของเครื่องนั้นด้วย) และส่งออกบันทึกการทำงานเป็น CSV
- **เครื่องจักร (กะ)** — ดึงรายชื่อเครื่องจักรจาก Google Apps Script (URL: `https://script.google.com/macros/s/AKfycbzHV6rgkcbf_5uz1xwCKDoJw97NadcNhv-B5gMRIz348BjIfbZDYHRYlnGtQJmFIrWH8Q/exec`) และแสดงกะเช้า (DAY) / กะดึก (NIGHT) ตามลำดับจากชีต (คอลัมน์ A จากบรรทัดที่ 2)
- **กิจกรรมการใช้งาน** — รวมทุกเหตุการณ์ (บันทึกงาน, แจ้งซ่อม, เครื่องจักร, สมาชิก, คำเชิญ, ผู้ใช้) เรียงตามเวลาล่าสุด

**บัญชี Admin ที่ตั้งค่าไว้แล้ว:** Firebase Auth เปิดใช้ provider **Email/Password** และมีบัญชี `admin@machlog.local` (ชื่อผู้ใช้ `Admin`) พร้อมเอกสาร `super_admins/{uid}` และ `users/{uid}` ส่วนบัญชี Google เดิมถูกยกเลิกสิทธิ์ Super Admin แล้ว จึงเห็นเฉพาะหน้าจอใช้งานปกติของทีม

**การตั้งค่า Super Admin ครั้งแรก / เพิ่มผู้ดูแลใหม่** (ทำผ่าน Firebase Console หรือ Admin SDK เท่านั้น เพราะ rules ไม่อนุญาตให้ผู้ใช้ทั่วไปสร้างสิทธิ์นี้เอง):

1. เข้าสู่ระบบแอปด้วยบัญชีที่จะเป็นผู้ดูแลระบบหนึ่งครั้ง เพื่อให้เกิดเอกสาร `users/{uid}` และดู `uid` ของบัญชีนั้น (หรือสร้างบัญชี Email/Password ใน Firebase Authentication แล้วเพิ่มอีเมลในรูปแบบ `<ชื่อผู้ใช้>@machlog.local`)
2. ไปที่ **Firestore Database → Data → Start collection** ตั้งชื่อ collection ว่า `super_admins`
3. สร้างเอกสารโดยใช้ **Document ID = `{uid}`** ของบัญชีนั้น และใส่ฟิลด์ `uid` (ค่า uid เดียวกัน), `email`, `displayName`, `createdAt` (timestamp)
4. โหลดหน้าเว็บใหม่ (หรือออกแล้วเข้าใหม่) จะเห็นเมนู **ระบบหลังบ้าน** — หลังจากนั้นสามารถแต่งตั้ง/ยกเลิก Super Admin คนอื่นผ่านแท็บ "ผู้ใช้งาน" ได้เลย

> หมายเหตุ: Super Admin อ่าน แก้ไข และลบข้อมูลได้ทุก collection ทุกทีมผ่านระบบหลังบ้าน (ตรวจสอบทุกครั้งก่อนยืนยันการลบเพราะไม่สามารถย้อนกลับได้) ส่วนบัญชีทั่วไปยังเขียนได้ตามบทบาทในทีมเท่านั้น และ Super Admin ไม่สามารถยกเลิกสิทธิ์ Super Admin หรือลบโปรไฟล์ของตัวเองได้

### โครงสร้างข้อมูลใน Firestore

| Collection | เอกสาร | เนื้อหา |
| --- | --- | --- |
| `users` | `{uid}` | โปรไฟล์ผู้ใช้ (ชื่อ, อีเมล) อ่าน/เขียนได้เฉพาะเจ้าของ (และ Super Admin อ่าน/แก้ไข/ลบได้ทั้งหมด) |
| `super_admins` | `{uid}` | รายชื่อผู้ดูแลระบบสูงสุด (เข้าถึงระบบหลังบ้านได้ทุกทีม) จัดการได้โดย Super Admin เท่านั้น |
| `teams` | `{teamId}` | ข้อมูลทีม/โรงงาน (`name`, `ownerId`) |
| `team_members` | `{teamId}_{uid}` | สมาชิกทีมและบทบาท (`admin` / `editor` / `viewer`) |
| `team_invitations` | `{teamId}_{email}` | คำเชิญเข้าร่วมทีม (สถานะ `pending` / `accepted` / `declined`) |
| `machines` | `{machineId}` | ข้อมูลเครื่องจักร เกณฑ์ PM และสถานะปัจจุบัน (มี `teamId`, `ownerId`) |
| `machine_logs` | `{logId}` | บันทึกการทำงานรายกะ (เพิ่มและลบได้ แก้ไขไม่ได้) |
| `maintenance_alerts` | `{alertId}` | ใบแจ้งซ่อม/แผน PM (ปิดงานแล้วแก้ไขไม่ได้) |

เอกสาร `machines`, `machine_logs`, `maintenance_alerts` ทุกฉบับมีฟิลด์ `teamId` ข้อมูลจึงแยกตามทีมอย่างสมบูรณ์ สมาชิกในทีมมองเห็นข้อมูลร่วมกัน และสิทธิ์การเขียนเป็นไปตามบทบาท (`admin`/`editor` เขียนได้, `viewer` อ่านอย่างเดียว, ลบเครื่องจักรได้เฉพาะ `admin`) ส่วน Super Admin (`super_admins/{uid}`) อ่านข้อมูลทุกทีมได้เพื่อแสดงในระบบหลังบ้าน รายละเอียดกติกาความปลอดภัยดูได้ที่ `firestore.rules`, `firebase-blueprint.json` และ `security_spec.md`

## Environment variables (ไม่บังคับ)

ไฟล์ `.env.example` มีตัวแปรตัวอย่างสำหรับการใช้งานร่วมกับ Gemini API และ AI Studio:

```bash
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
```

แอป MachLog ในเวอร์ชันนี้ทำงานได้โดยไม่ต้องใช้ตัวแปรเหล่านี้ ถ้าต้องการตั้งค่าให้คัดลอกเป็น `.env.local` แล้วใส่ค่าจริง

## โครงสร้างโปรเจกต์

```text
Machine-main/
├── firebase-applet-config.json   # ค่า config ของ Firebase Web App
├── firebase-blueprint.json       # สคีมาข้อมูลอ้างอิง
├── firestore.rules               # Security Rules ของ Cloud Firestore
├── security_spec.md              # ข้อกำหนดความปลอดภัยและตัวอย่างการโจมตี
├── eslint.config.js              # ESLint สำหรับตรวจ firestore.rules
├── index.html                    # หน้า HTML หลัก (โหลดฟอนต์และ Google Identity Services)
├── vite.config.ts                # ตั้งค่า Vite
├── src/
│   ├── main.tsx                  # จุดเริ่มต้นของแอป
│   ├── App.tsx                   # สถานะหลัก เลือกโหมดคลาวด์/สาธิต และ modal ต่าง ๆ
│   ├── firebase.ts               # เริ่มต้น Firebase, Google Sign-In และตัวช่วยจัดการ error
│   ├── types.ts                  # ประเภทข้อมูล (Machine, MachineLog, MaintenanceAlert)
│   ├── index.css                 # Tailwind และธีมสี/ฟอนต์
│   ├── components/
│   │   ├── AuthGate.tsx          # หน้าเข้าสู่ระบบ + ปุ่มโหมดสาธิต
│   │   ├── Sidebar.tsx           # เมนูด้านข้างและข้อมูลผู้ใช้
│   │   ├── DashboardView.tsx     # แดชบอร์ด KPI และกราฟ
│   │   ├── MachinesView.tsx      # ตารางทะเบียนเครื่องจักร
│   │   ├── LogsView.tsx          # ตารางบันทึกการทำงานและปุ่มส่งออก CSV
│   │   ├── AlertsView.tsx        # ตารางใบแจ้งซ่อมบำรุง
│   │   ├── TeamManagerModal.tsx  # สร้างทีม เชิญสมาชิก กำหนดบทบาท และตอบรับคำเชิญ
│   │   ├── AdminView.tsx         # ระบบหลังบ้าน (Super Admin Console) + ตัวกรอง/แท็บ
│   │   ├── admin/                # แผงข้อมูลในระบบหลังบ้าน (ภาพรวม ทีม ผู้ใช้ เครื่องจักร บันทึก แจ้งซ่อม กิจกรรม)
│   │   ├── Modals.tsx            # ฟอร์มเพิ่ม/แก้ไข/ลบ และอัปเดตงานซ่อม
│   │   └── ErrorBoundary.tsx     # หน้าจอเมื่อเกิดข้อผิดพลาด
│   ├── assets/images/            # รูปภาพประกอบ
│   └── lib/
│       ├── constants.ts          # ป้ายชื่อสถานะ ขีดจำกัดฟิลด์ และรายการโซน/ประเภทเครื่อง
│       ├── utils.ts              # ฟังก์ชันวันที่ ตัวเลข CSV และตัวช่วยทั่วไป
│       ├── maintenanceRules.ts   # กติกาสร้างแจ้งเตือนอัตโนมัติ (ใช้ร่วมกันทั้งสองโหมด)
│       ├── sampleFactoryData.ts  # ชุดข้อมูลตัวอย่าง
│       ├── firestoreService.ts   # การอ่าน/เขียน Cloud Firestore (เครื่องจักร บันทึก แจ้งซ่อม)
│       ├── teamService.ts        # จัดการทีม สมาชิก และคำเชิญบน Cloud Firestore
│       ├── adminService.ts       # ตรวจสิทธิ์ Super Admin, ติดตามข้อมูลทุก collection, แต่งตั้ง/ยกเลิกสิทธิ์
│       ├── seedData.ts           # เขียนข้อมูลตัวอย่างลง Firestore
│       └── demoStore.ts          # การอ่าน/เขียนข้อมูลในเบราว์เซอร์สำหรับโหมดสาธิต
```

## Scripts ที่มีให้

| คำสั่ง | หน้าที่ |
| --- | --- |
| `bun run dev` | เปิด dev server ที่พอร์ต 3000 |
| `bun run build` | build ไฟล์สำหรับใช้งานจริงลง `dist/` |
| `bun run preview` | เปิดไฟล์ build เพื่อทดลอง |
| `bun run lint` | ตรวจ TypeScript (`tsc --noEmit`) |
| `bun run clean` | ลบ `dist/` และ `server.js` |

## แก้ปัญหาเบื้องต้น

| อาการ | สาเหตุและวิธีแก้ |
| --- | --- |
| `auth/unauthorized-domain` หรือหน้า Google ขึ้น error | ยังไม่ได้เพิ่มโดเมนใน **Authentication → Settings → Authorized domains** |
| `missing initial state` ตอนเข้าสู่ระบบ | เบราว์เซอร์แยกพื้นที่เก็บข้อมูลของ popup ให้กด "เปิดแอปในแท็บใหม่" หรือใช้ "ลองเข้าสู่ระบบด้วยวิธีสำรอง" |
| ขึ้น "ปิดหน้าต่างเข้าสู่ระบบก่อนดำเนินการเสร็จสิ้น" | ปิดหน้าต่าง Google หรือถูกบล็อก ก็ให้ลองปุ่มเข้าสู่ระบบอีกครั้งในแท็บใหม่ |
| เข้าสู่ระบบได้แต่เขียนข้อมูลไม่ได้ (`PERMISSION_DENIED`) | ต้อง deploy `firestore.rules` ล่าสุด (rules แบบทีม) และบัญชี Google ต้องมีอีเมลยืนยันแล้ว |
| เขียนข้อมูลไม่ได้ทั้งที่ rules ถูก | ตรวจว่า `firestoreDatabaseId` ใน `firebase-applet-config.json` ตรงกับ database จริง และ `firebase.json` ชี้ database เดียวกัน |
| ขึ้นข้อความ "เริ่มต้นทีมงานไม่สำเร็จ" หรือโหลดข้อมูลไม่สำเร็จ | ยังใช้ rules เวอร์ชันเก่าอยู่ ให้รัน `firebase deploy --only firestore:rules` แล้วโหลดหน้าใหม่ |
| ปุ่มแก้ไข/ลบเครื่องจักรหรือบันทึกงานหายไป | บทบาทในทีมเป็น `viewer` (อ่านอย่างเดียว) ให้ `admin` เปลี่ยนบทบาทในหน้าจัดการทีม หรือใช้ทีมที่เป็น `admin`/`editor` |
| ลบเครื่องจักรไม่ได้ | เฉพาะบทบาท `admin` เท่านั้นที่ลบเครื่องจักรได้ |
| ไม่เห็นเมนู "ระบบหลังบ้าน" | บัญชีนี้ยังไม่มีเอกสาร `super_admins/{uid}` (หรือเข้าสู่ระบบด้วย Google แทนปุ่ม Admin) ให้ใช้ปุ่ม "เข้าสู่ระบบด้วย Admin" หรือสร้างเอกสาร `super_admins/{uid}` ตามหัวข้อ "ระบบหลังบ้าน (Super Admin Console)" แล้วโหลดหน้าใหม่ |
| เข้าสู่ระบบ Admin ไม่ได้ / ขึ้นชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง | ตรวจว่าเปิด provider **Email/Password** ใน Firebase Authentication แล้ว และบัญชี `admin@machlog.local` มีอยู่จริง (เปลี่ยนรหัสผ่านได้ใน Firebase Console → Authentication → Users) |
| ระบบหลังบ้านขึ้น "ไม่สามารถโหลดข้อมูลบางส่วนได้" | ยังใช้ `firestore.rules` เวอร์ชันเก่าที่ไม่รู้จัก `super_admins` ให้ deploy rules ล่าสุดก่อน แล้วโหลดหน้าใหม่ |
| แดชบอร์ดว่างหลังเข้าสู่ระบบ | ยังไม่มีข้อมูลในทีมนี้ ให้กด "โหลดข้อมูลตัวอย่าง (6 เครื่อง)" หรือเพิ่มเครื่องจักรเอง |
| พอร์ต 3000 ถูกใช้งานอยู่ | หยุดโปรเซสเดิม หรือรัน `bunx vite --port 5173 --host 0.0.0.0` แล้วเพิ่ม domain ใน Authorized domains |
| หน้าเว็บโหลดรูปไม่ขึ้นใน production | ต้อง build ผ่าน `bun run build` ซึ่งมีปลั๊กอิน copy รูปจาก `src/assets` ไปที่ `dist/src/assets` ให้แล้ว |
| `bun install` แจ้ง Unknown lockfile version | ใช้ bun 1.3 ขึ้นไป หรือรัน `bun install --no-frozen-lockfile` |
