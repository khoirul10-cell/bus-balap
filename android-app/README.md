# BusCam Rover — Android Source Project

Proyek source kode Android native (Kotlin + Hardware-Accelerated WebView) yang tersinkronisasi langsung dengan aplikasi web BusCam Rover di Cloud.

## Fitur Khusus HP Android
- **Sinkronisasi Otomatis dengan Web (OTA)**: Mengambil tampilan, fitur teleoperasi, dan game simulasi 3D terbaru langsung dari URL Cloud tanpa perlu compile ulang APK setiap pembaruan web.
- **Dukungan LAN ESP32-CAM (`http://` & `ws://`)**: Sudah dikonfigurasi dengan `network_security_config.xml` dan `MIXED_CONTENT_ALWAYS_ALLOW` agar kamera MJPEG port 80 dan WebSocket motor port 81 tetap lancar di jaringan WiFi lokal.
- **Optimasi Otomatis HP RAM 2 GB**: Mendeteksi `isLowRamDevice` / total RAM <= 2,5 GB dan otomatis mengaktifkan `?lowmem=1` serta `onTrimMemory`.

## Cara Compile Menjadi File `.APK` Siap Install
### Opsi 1 — Android Studio (Lokal)
1. Buka folder `android-app/` di **Android Studio** (Jellyfish / Koala atau lebih baru).
2. Tunggu Gradle Sync selesai.
3. Pilih menu **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
4. File `.apk` tersedia di `app/build/outputs/apk/debug/app-debug.apk` atau `release/app-release.apk`.
5. Unggah file `.apk` tersebut ke **Panel Admin -> Rilis Aplikasi .APK** di dashboard web agar pengguna lain dapat langsung mengunduhnya dari tombol atas.

### Opsi 2 — Otomatis via GitHub Actions
Workflow `.github/workflows/build-android-apk.yml` sudah disertakan untuk mem-build `BusCamRover.apk` secara otomatis di cloud GitHub setiap kali web atau `android-app/` diperbarui.
