# Paper Collage

พิมพ์หัวข้อ แล้วได้คลิปแนวตั้ง 9:16 สไตล์กระดาษตัดแปะเป็นไฟล์ MP4 พร้อมโพสต์ ต้องมี Node.js 22 ขึ้นไป

```
/plugin install paper-collage --marketplace nikola63982369/paper-collage-video
```

- `/paper-collage:make หัวข้อ` ทำคลิปตั้งแต่หาข้อเท็จจริง เขียนสตอรีบอร์ด เลือกภาพ ตรวจ จนเรนเดอร์เสร็จ
- `/paper-collage:check ไฟล์.mp4` ตรวจว่าทำไมคลิปเปิดบนมือถือไม่ได้ และทำไฟล์ใหม่ที่เล่นได้
- `/paper-collage:share ไฟล์.mp4` ทำหน้าเว็บให้คนกดเล่นและกดดาวน์โหลด

`template/` คือโปรเจกต์ Remotion ที่คำสั่งแรกคัดลอกไปใช้ มีชิ้นกระดาษวาดด้วยโค้ด 63 ชิ้น เพลง และเสียงประกอบ `examples/` มีคลิปร้านอาหารที่ใช้ภาพถ่ายจริงเป็นหลัก

**ข้อมูลของคุณไปที่ไหนบ้าง** การเรนเดอร์และตรวจไฟล์ทำในเครื่องของคุณ เมื่อใช้ผ่าน Claude Code ข้อความและภาพที่ Claude เปิดดูจะถูกส่งให้ Claude ตามปกติ และ Claude จะค้นเว็บหาข้อเท็จจริงของหัวข้อ ส่วนที่ต่ออินเทอร์เน็ตนอกจากนั้นมีเท่านี้ `npm install` กับการเรนเดอร์ครั้งแรกโหลดโปรแกรมที่ต้องใช้ `npm run dev` ถาม npm ว่ามี Remotion รุ่นใหม่ไหม การลบพื้นหลังโหลดโมเดลราว 1 GB การค้นภาพส่งคำค้นไปที่ Openverse กับ Wikimedia Commons แล้วโหลดภาพที่เลือกจากเว็บที่ฝากภาพนั้น และหน้าเว็บจาก `share` โหลดฟอนต์จาก Google Fonts ตอนมีคนเปิดดู คำสั่ง `share` ส่งคลิปขึ้นเว็บเป็นลิงก์ก็ต่อเมื่อคุณตอบตกลง

**สัญญา** โค้ด ชิ้นกระดาษที่วาด เพลง และเสียง เป็น MIT และใช้ในคลิปของคุณได้โดยไม่ต้องให้เครดิต Remotion ฟรีสำหรับบุคคล องค์กรไม่แสวงกำไร และบริษัทไม่เกิน 3 คน บริษัทที่ใหญ่กว่านั้นต้องซื้อสัญญา หน่วยงานรัฐ สถานศึกษา บริษัทลูกที่ทำการค้า และสมาคมการค้า ต้องขออนุญาตเป็นลายลักษณ์อักษรจาก Remotion ก่อนใช้แบบฟรี ดู [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

**English:** type a topic and get a finished vertical paper-collage video as an MP4. `make` researches, writes the storyboard, picks pictures, checks every scene and renders with Remotion. `check` finds out why an MP4 won't play on a phone and writes a copy that does. `share` builds a player page with a working download button. Needs Node.js 22 or later. The library has 63 paper pieces drawn by code.

**Where your data goes:** rendering and file checks run on your computer. In Claude Code, your text and the pictures Claude looks at are sent to Claude as usual, and Claude searches the web for facts about your topic. Beyond that, only these go online: `npm install` and the first render download the programs they need, `npm run dev` asks npm whether a newer Remotion exists, background removal downloads a model of about 1 GB, photo search sends your search words to Openverse and Wikimedia Commons and downloads the photo you pick from the site that hosts it, and pages made by `share` load a font from Google Fonts when someone opens them. `share` puts a clip online as a link only after you say yes.

MIT licence for the code, drawn pieces and sounds. Fonts, example photographs and Remotion keep their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). You may use the drawn pieces, music and sounds in your own videos and pictures without credit or licence text. Remotion is free for individuals, non-profits and companies of up to 3 people; larger companies need a paid licence. Government bodies, educational institutions, commercial subsidiaries and trade associations need written permission from Remotion before using the free licence.
