# 🌾 Agri-IoT Dashboard (Toba Smart Farming)

**Agri-IoT Dashboard** adalah sistem antarmuka cerdas berbasis web (Single Page Application) yang terintegrasi secara *real-time* via MQTT ke perangkat mikrokontroler **ESP32**, serta tercatat permanen di *Cloud* menggunakan arsitektur **AWS DynamoDB**. Proyek ini ditujukan khusus untuk mendampingi pelaku pertanian pintar (Smart Farming) dalam membaca dan memahami alam secara akurat melalui sensor digital.

![Dashboard Preview](https://images.unsplash.com/photo-1592982537447-6f2b680c6543?ixlib=rb-4.0.3&auto=format&fit=crop&w=1500&q=80) 
*(Ilustrasi Tema Antarmuka 'Warm Light')*

---

## ✨ Fitur Unggulan

- **🚀 Pemantauan Waktu Nyata (Real-Time)**: Suhu, Kelembapan, dan Intensitas Cahaya mentransfer pergerakan secara nirkabel dalam hitungan milidetik melalui jembatan **HiveMQ Cloud Broker** ke Server lokal.
- **📈 Grafik Histori Analitis**: Menghimpun seluruh data sensor dan menggambarkannya dalam *Chart.js* multigaris yang atraktif; bisa disaring (*Filter*) dari **1 Jam terakhir hingga 1 Minggu** penuh!
- **☁️ AWS DynamoDB Backend**: Lupakan hilangnya data karena listrik mati. Data ditarik dan dipusatkan otomatis setiap 10 detik ke basis data *NoSQL Amazon Web Services* selamanya dengan arsitektur Partition Key/Sort Key *(device_id, timestamp)*.
- **📒 Jurnal Pertanian Elektronik**: Fitur khusus berbentuk linimasa (*feed*) tempat petani mencatat pemupukan, penyiraman, maupun mengunggah foto *(image upload)* tanaman yang terarsipkan rapi di backend Node.js.
- **🚥 AI Deteksi Status Offline/Online (LWT Fallback)**: Menampilkan status **Aktif/Terputus** ESP32 secara instan. Fallback mendeteksi paket telemetri aktif jika koneksi berkedip.

---

## 🛠️ Konfigurasi Perangkat Keras Hardware
Sistem dirancang untuk menopang sensor dasar pertanian standar berbiaya rendah dengan tingkat presisi memadai.
*   **Papan Mikrokontroler**: ESP32 (WROOM)
*   **Sensor Suhu & Kelembapan**: DHT22 ➔ `Pin Data: GPIO 21`
*   **Sensor Cahaya (I2C)**: BH1750 ➔ `SDA: GPIO 18`, `SCL: GPIO 19`

---

## 💻 Tech Architecture

*   **Front-End**: Vanilla HTML5, CSS3 *(Flexbox & Grid Light Theme)*, JavaScript Asli (ES6), Socket.io Client, Chart.js.
*   **Back-End**: Node.js (v24), Express framework, MQTT.js, Socket.io, Multer (image parsing).
*   **Database**: `@aws-sdk/lib-dynamodb` (TimeSeries Logger) & Local JSON Database (Untuk Jurnal Teks).

---

## ⚙️ Petunjuk Pemasangan (Instalasi & Menjalankan)

1. **Jadikan Repositori Milik Anda**  
   Unduh atau *clone* kode ini ke komputer Anda.
   ```bash
   git clone https://github.com/albertsagala/agri-iot-dashboard-tobasmartfarming.git
   cd agri-iot-dashboard-tobasmartfarming
   ```

2. **Instal Dependensi**  
   Pastikan Anda sudah memiliki Node.js (direkomendasikan versi 20 ke atas), lalu jalankan:
   ```bash
   npm install
   ```

3. **Inisialisasi Keamanan Lingkungan (.env)**  
   Buat tabel baru di AWS DynamoDB dengan *Partition Key*: `device_id` (String) dan *Sort Key*: `timestamp` (Number). Beri nama tabel **SensorData**.
   Buat file bernama `.env` di folder utama (sejajar dengan `server.js`) lalu isi dengan:
   ```env
   AWS_REGION=ap-southeast-1
   AWS_ACCESS_KEY_ID=MASUKKAN_KEY_ANDA
   AWS_SECRET_ACCESS_KEY=MASUKKAN_SECRET_ANDA
   DYNAMODB_TABLE=SensorData
   ```

4. **Nyalakan Server!**  
   ```bash
   node server.js
   ```
   *Dashboard Anda siap dihidangkan hidup-hidup pada browser `http://localhost:3000` !* 

---
*Didesain dan dikembangkan sebagai Prototipe Agraria IoT Modern.* 🌱
