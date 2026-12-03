# مشروع بن سعد لتأجير المعدات

تحتوي هذه الحزمة على ملفات المصدر والإعدادات المتوفرة للمشروع، بالإضافة إلى نسخة Release APK الجاهزة للتثبيت.

## المحتويات

- `src/`: ملفات TypeScript وReact Native للشاشات والمكونات والخدمات.
- `app.json`: إعدادات Expo وAndroid.
- `package.json`: الاعتماديات وأوامر المشروع.
- `android/app/build/outputs/apk/release/app-release.apk`: نسخة Android Release الجاهزة.

## التشغيل والبناء

بعد تثبيت Node.js وExpo والاعتماديات:

```bash
npm install
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

تم استبعاد `node_modules` وملفات Gradle المؤقتة من الأرشيف لتقليل حجمه، ويمكن إعادة إنشائها بواسطة `npm install` و`expo prebuild`.
