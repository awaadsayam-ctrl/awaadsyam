# منصة عواد صيام لتعليم اللغة الإنجليزية

موقع ثابت يعمل على **GitHub Pages**، وقاعدة البيانات وتسجيل الدخول على **Firebase**.

| الصفحة | الوظيفة |
|---|---|
| `index.html` | الصفحة الرئيسية: تعريف بالمنصة والمميزات والباقات |
| `login.html` | تسجيل الدخول وإنشاء حساب (طالب / ولي أمر) |
| `student.html` | لوحة الطالب: الدروس، الاختبارات، المذكرات، اللايف، ربط ولي الأمر |
| `exam.html` | حل الاختبار بالوقت والتصحيح الفوري |
| `parent.html` | لوحة ولي الأمر: متابعة الأبناء وكود ولي الأمر |
| `teacher.html` | لوحة المعلم: الطلاب والاشتراكات والمحتوى والنتائج |

طالما إعدادات Firebase فارغة، تعمل المنصة **بوضع تجريبي**، وبياناتها محفوظة في المتصفح فقط. حسابات التجربة كلها بكلمة المرور `123456`:
`student@demo.com` و `parent@demo.com` و `teacher@demo.com`.

---

## أولًا: رفع الموقع على GitHub Pages
1. ارفع كل الملفات على الريبو (الفرع `main`).
2. من الريبو: **Settings ← Pages ← Source: Deploy from a branch ← main / (root) ← Save**.
3. بعد دقيقة يظهر رابط الموقع، مثل: `https://awaadsayam-ctrl.github.io/awadsayam/`.

## ثانيًا: إعداد Firebase (بحساب awaadsayam@gmail.com)
1. افتح [console.firebase.google.com](https://console.firebase.google.com) ← **Add project** ← اسم المشروع ← أكمل الخطوات.
2. **Authentication ← Get started ← Email/Password ← Enable ← Save**.
3. **Authentication ← Settings ← Authorized domains ← Add domain** وأضف: `awaadsayam-ctrl.github.io`.
4. **Firestore Database ← Create database ← اختر أقرب موقع (مثل `europe-west` أو `me-central`) ← Production mode**.
5. **Firestore ← Rules**: امسح المكتوب، والصق محتوى ملف `firestore.rules` كاملًا، ثم **Publish**.
6. **Project settings (⚙️) ← Your apps ← أيقونة الويب `</>`** ← سجّل التطبيق، وانسخ قيم `firebaseConfig`.
7. افتح `assets/js/config.js` والصق القيم داخل `firebaseConfig`.
8. **مهم:** أنشئ حساب المعلم فورًا من **Authentication ← Users ← Add user** بالبريد `awaadsayam@gmail.com` وكلمة مرور قوية، قبل ما حد تاني يسجّل بالإيميل ده.

> لإضافة مساعد للمعلم: أضف بريده في `TEACHER_EMAILS` داخل `config.js`، **وفي** دالة `isTeacher()` داخل `firestore.rules`، ثم أعد نشر القواعد.

## ثالثًا: التشغيل اليومي
- **تفعيل اشتراك طالب:** لوحة المعلم ← الطلاب ← تفعيل ← اختر الباقة والمدة.
- **الدروس:** ارفع الفيديو على YouTube بوضع **غير مُدرج (Unlisted)** أو Vimeo أو Google Drive، والصق الرابط في الدرس.
- **المذكرات:** ارفع ملف PDF على Google Drive بصلاحية **أي شخص لديه الرابط**، والصق الرابط.
- **اللايف:** أضف موعد الحصة ورابط Zoom أو Meet. الزر يظهر للطالب قبل الموعد بنصف ساعة، وبعد الحصة أضف رابط التسجيل.
- **الأسعار ورقم الواتساب:** من `assets/js/config.js` (`PLANS` و `WHATSAPP`).

## ملاحظات أمان (للمرحلة الثانية)
- العلامة المائية المتحركة باسم الطالب ورقمه تظهر فوق الفيديو والمذكرات. لكن روابط YouTube وDrive نفسها ممكن تتنسخ. للحماية القوية (تشفير DRM)، يُنصح بالانتقال إلى **VdoCipher** أو **Bunny Stream**.
- قفل الدروس حسب الباقة يتم داخل المتصفح. لقفل كامل من السيرفر، نحتاج Firebase Cloud Functions، وده يتطلب خطة Blaze.
- تصحيح الاختبارات يتم داخل المتصفح.
