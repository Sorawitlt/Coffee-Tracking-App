# เปิดใช้สำรองขึ้น Google Drive (ทำครั้งเดียว)

แอปนี้ไม่มีเซิร์ฟเวอร์ จึงต้องมี **Client ID** ของ Google เพื่อบอกว่าเว็บไหนขอเข้า Drive ได้ เจ้าของแอปเป็นคนสร้างเอง ฟรี
ยังไม่ได้ใส่ Client ID = แอปซ่อนส่วน Google Drive และทำงานเหมือนเดิมทุกอย่าง

> **Client ID เปิดเผยได้** (ฝังอยู่ในหน้าเว็บอยู่แล้ว) · **Client secret ห้ามส่งให้ใครและห้ามใส่ใน repo** แอปนี้ไม่ใช้

## ค่าที่ต้องใช้

| ช่อง | ค่า |
|-----|----|
| Application type | **Web application** |
| Authorized JavaScript origins | `https://sorawitlt.github.io` (ไม่มี `/` ท้าย ไม่มีชื่อแอปต่อท้าย) |
| Authorized redirect URIs | เว้นว่าง |
| API ที่ต้องเปิด | **Google Drive API** |
| สิทธิ์ที่แอปขอ | `https://www.googleapis.com/auth/drive.file` (เฉพาะไฟล์ที่แอปสร้างเอง — Google จัดเป็น non-sensitive) |

## แบบที่แนะนำ: Personal mode (ใช้คนเดียว)

เข้าได้เฉพาะบัญชี Google ที่สร้าง · ไม่ต้องส่งแอปให้ Google ตรวจ · ไม่มีหน้าเตือน "unverified app" · ไม่ต้องอนุญาตใหม่ทุก 7 วัน

1. เข้า Google ด้วย **บัญชีที่อยากให้เก็บไฟล์สำรอง**
2. เปิด[หน้าช่วยเหลือของ Google เรื่อง Google Auth Platform](https://support.google.com/cloud/answer/15544987) แล้วกดลิงก์ **Personal mode onboarding page**
3. เลือก **Create a new project** (อย่าใช้โปรเจกต์ของแอปอื่น: เลือก Personal แล้วเปลี่ยนกลับไม่ได้ และโปรเจกต์แบบอื่นเปลี่ยนมาเป็น Personal ไม่ได้)
4. เลือก **Web application** ใส่ค่าตามตาราง · ไม่ต้องติ๊ก "Use this client for an AI-powered agent"
5. อ่านและยอมรับข้อตกลงของ Google แล้วกด **Continue**
6. คัดลอก **Client ID** (ลงท้ายด้วย `.apps.googleusercontent.com`)
7. ถ้าหน้านั้นไม่มีช่อง JavaScript origins: เมนู **Google Auth Platform → Clients** → เปิดไคลเอนต์ที่เพิ่งสร้าง → เพิ่มใน **Authorized JavaScript origins** → Save
8. เมนู **APIs & Services → Library** → ค้นหา **Google Drive API** → **Enable** (ดูว่าเลือกโปรเจกต์ที่เพิ่งสร้างอยู่)

## อีกแบบ: External (ให้คนอื่นใช้ด้วย)

สร้างโปรเจกต์ใหม่ → **Google Auth Platform → Get started** → Audience เลือก **External** → **Clients → Create client** ใส่ค่าตามตาราง → เปิด Drive API → **Audience → Publish app**

ต้องกด **Publish app** ให้สถานะเป็น *In production*: ถ้าค้างที่ *Testing* จะเข้าได้เฉพาะบัญชีที่เพิ่มเป็น Test user และการอนุญาตหมดอายุทุก 7 วัน

## ใส่ค่าในแอป

ใส่ Client ID ใน `.env` บรรทัด `VITE_GOOGLE_CLIENT_ID=` แล้ว commit · ขึ้น default branch เมื่อไรส่วน Google Drive จะปรากฏใน 💾

## ถ้าติดขัด

| อาการ | สาเหตุ |
|------|-------|
| `origin_mismatch` | ที่อยู่เว็บใน JavaScript origins ไม่ตรง หรือเพิ่งแก้ (Google บอกว่าใช้เวลา 5 นาทีถึงหลายชั่วโมง) |
| `client_user_mismatch` | Personal mode แต่เข้าด้วยบัญชีอื่นที่ไม่ใช่บัญชีที่สร้าง |
| แอปบอกว่าการตั้งค่าฝั่ง Google ยังไม่ครบ | ยังไม่ได้เปิด Google Drive API |
| ใช้ไม่ได้หลังไม่ได้ใช้นานเกิน 6 เดือน | Google ลบไคลเอนต์ที่ไม่ได้ใช้ (แจ้งทางอีเมลก่อน 30 วัน และกู้คืนได้ภายใน 30 วัน) |

ข้อมูลจากเอกสารของ Google ตรวจเมื่อ 2026-12-31:
[Google Auth Platform](https://support.google.com/cloud/answer/15544987) ·
[Audience](https://support.google.com/cloud/answer/15549945) ·
[Clients](https://support.google.com/cloud/answer/15549257) ·
[Token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model) ·
[Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
