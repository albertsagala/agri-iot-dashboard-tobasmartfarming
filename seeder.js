require('dotenv').config();
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand } = require('@aws-sdk/lib-dynamodb');

const AWS_REGION = process.env.AWS_REGION || 'ap-southeast-1';
const DYNAMODB_ACTIVITIES = process.env.DYNAMODB_ACTIVITIES_TABLE || 'FarmActivities';

const client = new DynamoDBClient({ region: AWS_REGION });
const docClient = DynamoDBDocumentClient.from(client);

const activities = [
    { 
        judul: "Pemupukan Susulan Kentang Granola", 
        desc: "Memberikan pupuk NPK Mutiara 16-16-16 dosis 5 gr/tanaman di blok A. Kelembaban tanah saat ini cukup ideal (65%). Cuaca di Dataran Toba berawan teduh, sangat baik untuk penyerapan nutrisi tanah secara perlahan.", 
        img: "https://images.unsplash.com/photo-1599813350325-a6e54ee4ce21?auto=format&fit=crop&q=80", 
        timeOffset: 0 // Hari ini
    },
    { 
        judul: "Pengecekan Serangan Ulat Grayak", 
        desc: "Melakukan inspeksi rutin pagi hari di area penanaman Bawang Merah. Terdapat beberapa titik daun yang terlipat (indikasi larva). Segera dilakukan penyemprotan menggunakan bio-pestisida organik (Minyak Nimba / Neem Oil).", 
        img: "https://images.unsplash.com/photo-1530836369250-ef71a36166c2?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 1 // Kemarin
    },
    { 
        judul: "Pemasangan Mulsa Plastik Antisipasi Hujan", 
        desc: "Memasang mulsa plastik warna hitam-perak untuk persiapan bedengan bibit Jahe Merah seluas 500 meter persegi. Bertujuan untuk menekan pertumbuhan gulma membandel serta menstabilkan suhu perakaran di malam hari pegunungan.", 
        img: "https://images.unsplash.com/photo-1628102491629-778571d893a3?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 2 
    },
    { 
        judul: "Penyiangan Gulma Bedengan Bawang Putih", 
        desc: "Membersihkan rerumputan liar (gulma teki) yang sangat rakus merebut nutrisi di area bedengan bawang putih. Usia tanam bawang saat ini 30 HST (Hari Setelah Tanam). Kondisi daun hijau segar.", 
        img: "https://images.unsplash.com/photo-1592982537447-6f2b680c6543?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 3 
    },
    { 
        judul: "Aktivasi Pompa Irigasi Tetes Otomatis", 
        desc: "Sistem ESP32 kita mendeteksi tanah kering ekstrim di bawah 30% kelembaban absolut. Secara manual (Remote) kita mengaktifkan Relai Pompa Air untuk menyiram blok Bawang Merah selama 15 menit penuh.", 
        img: "https://images.unsplash.com/photo-1563514222686-2a62883edcb2?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 4 
    },
    { 
        judul: "Panen Puncak Kentang Super", 
        desc: "Momen membongkar umbi kentang raksasa di Bedeng Sektor Utara! Hasil panen sangat memuaskan, rata-rata bobot mencapai 250gr per umbi besar. Cuaca hari ini tercatat sangat cerah dengan suhu optimal 18°C.", 
        img: "https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 5 
    },
    { 
        judul: "Pembumbunan Tanah Tanaman Kentang", 
        desc: "Menaikkan dan menggemburkan volume gundukan tanah ke arah pangkal batang kentang berusia 45 hari. Bertujuan mutlak agar akar umbi leluasa membesar dan mencegah terpapar sinar UV langsung yang bisa memicu racun solanin (hijau).", 
        img: "https://images.unsplash.com/photo-1616212457493-4a0bfaa8d44e?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 6 
    },
    { 
        judul: "Rotasi Tanaman: Penyemaian Tomat Samosir", 
        desc: "Menyiapkan ribuan tray semai berisi benih Tomat Sayur untuk skema rotasi tanam pasca panen komoditas bawang merah bulan depan. Media semai menggunakan campuran kompos dan sekam bakar 1:1.", 
        img: "https://images.unsplash.com/photo-1592424040683-b541ece6bbd5?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 7 
    },
    { 
        judul: "Normalisasi Parit Drainase", 
        desc: "Bulan ini curah hujan diramalkan BMKG (Open-Meteo) akan meningkat tajam di kawasan Toba. Parit sedalam 40 cm sepanjang 100 meter blok bawang putih telah digali ulang agar laju air hujan lancar, menghindari penyakit layu fusarium.", 
        img: "https://images.unsplash.com/photo-1498638063990-88df7f29f9bd?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 8 
    },
    { 
        judul: "Update Alat / Kalibrasi Ulang Sensor ESP32", 
        desc: "Evaluasi data menunjukkan Sensor Suhu DHT22 mengalami deviasi bias naik 1.5 derajat Celcius mendadak pada siang hari dikarenakan letak tiang terlalu frontal terekspos matahari terik. Alat telah dipindah ke dalam kotak pelindung (Stevenson Screen).", 
        img: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&q=80", 
        timeOffset: 86400000 * 9 
    }
];

async function seed() {
    console.log("Memulai Injeksi 10 Aktivitas ke DynamoDB ("+DYNAMODB_ACTIVITIES+")...");
    for(let i = 0; i < activities.length; i++) {
        const a = activities[i];
        
        // Cek apakah data sudah ada berdasarkan timestamp ini, tetapi krn kita gunakan Date.now() yg dinamis per call, kita langsung gas saja Push baru, Dynamo tidak masalah.
        
        try {
            await docClient.send(new PutCommand({
                TableName: DYNAMODB_ACTIVITIES,
                Item: {
                    farm_id: 'TobasFarming',
                    timestamp: Date.now() - a.timeOffset,
                    judul: a.judul,
                    deskripsi: a.desc,
                    image_url: a.img,
                    isoDate: new Date(Date.now() - a.timeOffset).toISOString()
                }
            }));
            console.log(`[SUKSES] -> ${a.judul}`);
        } catch (e) {
            console.error(`[ERROR] Gagal input ${a.judul} | Alasan:`, e.message);
        }
    }
    console.log("SELESAI MENGINJEKSI 10 ACTIVITY! Silakan tutup skrip ini.");
}
seed();
