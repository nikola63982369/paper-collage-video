<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="https://github.com/nikola63982369/paper-collage-video/raw/main/docs/hero-still.webp">
    <img src="docs/hero.webp" width="100%" alt="ชื่อ Paper Collage Video ตัดจากกระดาษวางบนแผ่นรองตัด ข้าง ๆ เป็นมือถือกระดาษที่กำลังเล่นคลิปตัวอย่าง">
  </picture>
</p>

<h1 align="center">พิมพ์หัวข้อ ได้คลิปกระดาษพร้อมโพสต์</h1>

<p align="center">
  วิดีโอแนวตั้งสไตล์กระดาษตัดแปะสำหรับ TikTok, Reels และ Shorts จากคำสั่งเดียวใน Claude Code<br>
  ใช้เป็นเทมเพลต <a href="https://www.remotion.dev">Remotion</a> ธรรมดาก็ได้ ฟรี แก้ได้ แจกต่อได้ (<a href="#สัญญาอนุญาต">บางองค์กรต้องมีสัญญาของ Remotion</a>)
</p>

<p align="center">
  <a href="#สัญญาอนุญาต"><img src="docs/tag-mit.webp" height="40" alt="โค้ดใช้สัญญา MIT"></a>
  <a href="#เริ่มใช้"><img src="docs/tag-claude-code.webp" height="40" alt="ปลั๊กอินของ Claude Code"></a>
  <a href="#สัญญาอนุญาต"><img src="docs/tag-remotion.webp" height="40" alt="สร้างบน Remotion"></a>
  <a href="https://nodejs.org"><img src="docs/tag-node.webp" height="40" alt="ต้องมี Node.js 22 ขึ้นไป"></a>
</p>

<p align="center"><b>ภาษาไทย</b> | <a href="README.en.md">English</a></p>

## เริ่มใช้

ต้องมี [Node.js](https://nodejs.org) 22 ขึ้นไป แล้วพิมพ์ใน Claude Code เพื่อติดตั้งครั้งเดียว

```
/plugin install paper-collage --marketplace nikola63982369/paper-collage-video
```

จากนั้นบอกหัวข้อที่อยากได้

```
/paper-collage:make วิธีชงกาแฟดริปที่บ้าน 4 ขั้น
```

มีรูปร้านหรือสินค้าของคุณเอง วางไว้ในโฟลเดอร์แล้วบอกได้เลย อยากแก้คลิปเดิมก็ใช้คำสั่งเดียวกัน

<details>
<summary>Claude Code เก่ากว่า 2.1.275 ติดตั้งด้วยสองคำสั่งนี้</summary>

```
/plugin marketplace add nikola63982369/paper-collage-video
```

```
/plugin install paper-collage@paper-collage-video
```

</details>

## ทำงานอย่างไร

<p align="center"><img src="docs/steps.webp" width="100%" alt="สี่ขั้นต่อกันด้วยเส้นประ: กล่องคำพูด สมุดร่างฉาก ชิ้นกระดาษกับกรรไกร และมือถือที่เล่นคลิปเสร็จแล้ว"></p>

1. **บอกหัวข้อ** ข้อความบนจอเป็นภาษาไทยหรืออังกฤษก็ได้
2. **หาข้อเท็จจริงและร่างฉาก** ตัวเลขบนจอต้องมีที่มาในไฟล์ `facts.json`
3. **เลือกภาพ** จากชิ้นกระดาษในคลัง รูปของคุณเอง หรือภาพฟรีที่สัญญาให้ใช้ได้พร้อมเครดิต
4. **เรนเดอร์แล้วตรวจไฟล์** ได้ MP4 ที่เล่นบนมือถือได้

## ตัวอย่าง

### 4 ร้านอาหารไทยในกรุงเทพฯ

<p align="center"><img src="docs/example-food.webp" width="100%" alt="หกฉากจากคลิปร้านอาหาร: ตุ๊กตุ๊กหน้าวัดอรุณ ผัดไทย มาม่า หิวยัง หน้าหนังสือพิมพ์สรุป 4 ร้าน และชวนคอมเมนต์"></p>

ใช้ภาพถ่ายจริงเป็นหลัก มีโปรเจกต์เต็มให้เปิดแก้ต่อ ข้อมูลร้านและราคาตรวจจาก Wongnai เมื่อ 23 ธันวาคม 2026 ร้านไม่ได้จ้างหรือเกี่ยวข้องกับตัวอย่างนี้ เช็กใหม่ก่อนนำไปโพสต์ และให้เครดิตภาพตาม [CREDITS.md](plugins/paper-collage/examples/bangkok-thai-food/CREDITS.md)

### ชงกาแฟดริป 4 ขั้น

<p align="center"><img src="docs/example-coffee.webp" width="100%" alt="หกฉากจากคลิปกาแฟภาษาอังกฤษ: เปิดเรื่อง ชั่งกาแฟ บลูม เท หน้าหนังสือพิมพ์สรุป 4 ขั้น และชวนคอมเมนต์"></p>

ได้จากคำสั่งนี้คำสั่งเดียว ใช้แต่ชิ้นกระดาษในคลัง ผลแต่ละครั้งจะต่างกันไป

```
/paper-collage:make How to brew pour-over coffee in 4 steps
```

## ชิ้นกระดาษ 63 ชิ้น

<p align="center"><img src="docs/pieces.webp" width="100%" alt="ชิ้นกระดาษทั้ง 63 ชิ้นวางเรียงบนแผ่นรองตัด มีฉากหลัง ท้องฟ้า เมือง ของใช้ อุปกรณ์กาแฟ อาหาร ดอกไม้ และกระดาษโน้ต"></p>

วาดด้วยโค้ดทั้งหมด ใช้ในวิดีโอหรือภาพของคุณได้โดยไม่ต้องให้เครดิต เปิดดู[ชื่อของแต่ละชิ้น](plugins/paper-collage/skills/make/references/pieces.jpg)ได้

## สิ่งที่ชุดนี้ดูแลให้

- **ภาษาไทยไม่เพี้ยน** สระและวรรณยุกต์ไม่ลอย ไม่โดนตัด คำใหญ่ขยายให้พอดีจอเอง
- **เพลงและเสียงประกอบ** ทำด้วยโค้ด เสียงตกตรงจังหวะที่ภาพลง
- **ข้อความพ้นปุ่มของแอป** และอยู่บนจอนานพอให้อ่านทัน มีการทดสอบคอยเตือน
- **ไฟล์ที่เล่นบนมือถือได้** คุมบิตเรต คีย์เฟรม และรูปแบบไฟล์ แล้วตรวจให้หลังเรนเดอร์ทุกครั้ง

## คำสั่งใน Claude Code

| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `/paper-collage:make หัวข้อ` | ทำคลิปตั้งแต่ต้นจนได้ไฟล์ หรือแก้คลิปเดิม |
| `/paper-collage:check ไฟล์.mp4` | เปิดคลิปบนมือถือไม่ได้? ตรวจสาเหตุและทำไฟล์ใหม่ที่เล่นได้ ใช้กับคลิปจากโปรแกรมไหนก็ได้ |
| `/paper-collage:share ไฟล์.mp4` | ทำหน้าเว็บให้คนกดเล่นและกดดาวน์โหลด |

## ใช้โดยไม่มี Claude

```
git clone https://github.com/nikola63982369/paper-collage-video
node paper-collage-video/plugins/paper-collage/scripts/new_project.mjs my-clip
cd my-clip
npm install
npm run render
```

ได้คลิปตัวอย่างที่ `out/paper_collage.mp4` แก้ข้อความ ภาพ และจังหวะที่ `src/data/storyboard.ts` ไฟล์เดียว อยากเริ่มจากโปรเจกต์ร้านอาหาร เติม `--example bangkok-thai-food` ท้ายคำสั่ง `new_project.mjs`

| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `npm run dev` | เปิดดูและเลื่อนเวลาในเบราว์เซอร์ |
| `npm run sheet` | ดูทุกฉากในภาพเดียวที่ `out/sheet.jpg` |
| `npm run storyboard` แล้ว `npm test` | ตรวจว่าอ่านทัน ไม่ล้นจอ มีเครดิตภาพ และตัวเลขบนจอมีที่มาใน `facts.json` |
| `npm run render` | เรนเดอร์แล้วตรวจไฟล์ให้เอง |
| `npm run render:workspace` | แบบมีกรอบ BEFORE / AFTER |
| `npm run photos -- "coffee cup"` | หาภาพฟรีที่สัญญาให้ใช้ได้ พร้อมเครดิต |

Python ใช้เฉพาะตอนตัดพื้นหลังภาพของคุณเอง วาดชิ้นกระดาษใหม่ หรือทำเสียงใหม่ การเรนเดอร์ไม่ต้องใช้

## ข้อมูลของคุณไปที่ไหนบ้าง

การเรนเดอร์และตรวจไฟล์ทำในเครื่องของคุณ ส่วนที่ต่ออินเทอร์เน็ตมีเท่านี้

| ตอนไหน | เกิดอะไรขึ้น |
|---|---|
| ใช้ผ่าน Claude Code | ข้อความและภาพที่ Claude เปิดดูถูกส่งให้ Claude ตามปกติ และ Claude ค้นเว็บหาข้อเท็จจริงของหัวข้อ |
| `npm install` และการเรนเดอร์ครั้งแรก | โหลดโปรแกรมที่ต้องใช้ |
| `npm run dev` | ถาม npm ว่ามี Remotion รุ่นใหม่ไหม |
| ลบพื้นหลังภาพ | โหลดโมเดลราว 1 GB |
| ค้นหาภาพ | ส่งคำค้นไปที่ Openverse กับ Wikimedia Commons แล้วโหลดภาพที่เลือกจากเว็บที่ฝากภาพนั้น |
| ทำหน้าเว็บด้วย `share` | ส่งคลิปขึ้นเว็บเป็นลิงก์ก็ต่อเมื่อคุณตอบตกลง หน้าเว็บโหลดฟอนต์จาก Google Fonts ตอนมีคนเปิดดู |

## สัญญาอนุญาต

- **Remotion มีสัญญาของตัวเอง** ฟรีสำหรับบุคคล องค์กรไม่แสวงกำไร และบริษัทไม่เกิน 3 คน บริษัทที่ใหญ่กว่านั้นต้องซื้อ [Company License](https://www.remotion.dev/docs/license) หน่วยงานรัฐ สถานศึกษา บริษัทลูกที่ทำการค้า และสมาคมการค้า ต้องขออนุญาตเป็นลายลักษณ์อักษรจาก Remotion ก่อนใช้แบบฟรี
- **โค้ด ชิ้นกระดาษที่วาดด้วยโค้ด เพลง และเสียงประกอบ** เป็น [MIT](LICENSE) ชิ้นกระดาษ เพลง และเสียงใช้ในวิดีโอหรือภาพของคุณได้โดยไม่ต้องให้เครดิตและไม่ต้องแนบสัญญา
- **ฟอนต์** เป็น SIL Open Font License 1.1
- **ภาพถ่ายในตัวอย่างร้านอาหาร** เป็น CC BY, CC0 และสาธารณสมบัติ เป็นของผู้ถ่ายแต่ละคน ใช้ต่อต้องให้เครดิตตาม [CREDITS.md](plugins/paper-collage/examples/bangkok-thai-food/CREDITS.md)

รายละเอียดอยู่ใน [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## แก้ไขและทดสอบ

```
node plugins/paper-collage/scripts/new_project.mjs /tmp/try
cd /tmp/try && npm install && npm test
```

ถ้าแก้ตัวตรวจไฟล์ ตัวหาภาพ หรือข้อความแจ้งเตือน รัน `npm run test:kit` ในโปรเจกต์นั้นด้วย ส่วนการทดสอบของตัวสร้างโปรเจกต์และหน้าเว็บอยู่ใน `tests/` ต้องติดตั้ง ffmpeg ในเครื่องก่อน แล้วรัน `node --test tests/*.test.mjs` จากโฟลเดอร์ของ repo

แจ้งปัญหาหรือส่งการแก้ไขได้ที่หน้า GitHub ของโปรเจกต์
