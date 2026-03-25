require('dotenv').config();
const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const mqtt = require('mqtt');
const multer  = require('multer');
const path = require('path');
const fs = require('fs');

// AWS DynamoDB SDK
const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, PutCommand, QueryCommand } = require('@aws-sdk/lib-dynamodb');

const WEB_PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'tobafarming';

// ======================================
// 1. AWS DYNAMODB CONFIGURATION
// ======================================
const AWS_REGION = process.env.AWS_REGION || 'ap-southeast-1';
const DYNAMODB_TABLE = process.env.DYNAMODB_TABLE || 'SensorData';
const DYNAMODB_ACTIVITIES = process.env.DYNAMODB_ACTIVITIES_TABLE || 'FarmActivities';

let docClient;
try {
    const client = new DynamoDBClient({ region: AWS_REGION });
    docClient = DynamoDBDocumentClient.from(client);
    console.log("AWS DynamoDB Client Initialized.");
} catch(err) {
    console.error("AWS Configuration Error! Check your .env file.");
}

app.use(express.static('public'));
app.use(express.json());

const uploadDir = path.join(__dirname, 'public/uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: 'public/uploads/' });


// ======================================
// REST API ENDPOINTS
// ======================================

// [POST] ADMIN: Input Aktivitas ke DynamoDB (Hanya yang tahu password)
app.post('/api/aktivitas', upload.single('foto'), async (req, res) => {
    if (req.body.password !== ADMIN_PASSWORD) {
        return res.status(401).json({ error: 'Password Admin Salah! Akses Ditolak.' });
    }

    const judul = req.body.judul || 'Tanpa Judul';
    const desc = req.body.deskripsi || '';
    const fileUrl = req.file ? '/uploads/' + req.file.filename : null;
    
    try {
        await docClient.send(new PutCommand({
            TableName: DYNAMODB_ACTIVITIES,
            Item: {
                farm_id: 'TobasFarming', // Partition Key
                timestamp: Date.now(),   // Sort Key
                judul: judul,
                deskripsi: desc,
                image_url: fileUrl,
                isoDate: new Date().toISOString()
            }
        }));
        res.json({ msg: 'Aktivitas berhasil dicatat permanen ke AWS DynamoDB!' });
    } catch (e) {
        console.error("Gagal simpan aktivitas:", e.message);
        res.status(500).json({ error: e.message });
    }
});

// [GET] Tarik Data Aktivitas dari DynamoDB
app.get('/api/aktivitas', async (req, res) => {
    try {
        const result = await docClient.send(new QueryCommand({
            TableName: DYNAMODB_ACTIVITIES,
            KeyConditionExpression: "farm_id = :id",
            ExpressionAttributeValues: { ":id": "TobasFarming" },
            ScanIndexForward: false // Data terbaru duluan (Descending)
        }));
        res.json(result.Items || []);
    } catch (e) {
        console.error("AWS DynamoDB Query Error:", e.message);
        res.json([]); 
    }
});

// [GET] History Sensor dari AWS DYNAMODB
app.get('/api/sensors', async (req, res) => {
    const range = req.query.range || '1h'; 
    let msToSub = 60 * 60 * 1000;
    if (range === '3h') msToSub *= 3;
    else if (range === '24h') msToSub *= 24;
    else if (range === '3d') msToSub *= 24 * 3;
    else if (range === '7d') msToSub *= 24 * 7;
    
    const cutoffTimeMs = Date.now() - msToSub;

    try {
        const result = await docClient.send(new QueryCommand({
            TableName: DYNAMODB_TABLE,
            KeyConditionExpression: "device_id = :id AND #ts >= :cutoff",
            ExpressionAttributeNames: { "#ts": "timestamp" },
            ExpressionAttributeValues: {
                ":id": "ESP32_Kehutanan_Node1",
                ":cutoff": cutoffTimeMs
            }
        }));
        
        const mappedData = result.Items.map(item => ({
            timestamp: item.isoDate, temp: item.temperature, hum: item.humidity, light: item.light,
            pompa: item.pompa || 0, lampu: item.lampu || 0
        }));
        res.json(mappedData);
    } catch (err) {
        res.status(500).json([]);
    }
});


// ======================================
// MQTT & AWS WRITE CRONJOB
// ======================================
let latestTemp = null, latestHum = null, latestLight = null, latestDeviceStatus = 'Menunggu Alat...';
let latestPompa = 0, latestLampu = 0;

setInterval(async () => {
    if (latestTemp !== null && latestHum !== null && latestLight !== null && docClient) {
        try {
            await docClient.send(new PutCommand({
                TableName: DYNAMODB_TABLE,
                Item: {
                    device_id: 'ESP32_Kehutanan_Node1',
                    timestamp: Date.now(),
                    temperature: latestTemp,
                    humidity: latestHum,
                    light: latestLight,
                    pompa: latestPompa,
                    lampu: latestLampu,
                    isoDate: new Date().toISOString()
                }
            }));
        } catch (error) {
            console.error("AWS DynamoDB Insert Error:", error.message);
        }
    }
}, 10000); 

// ==== ENGIN SCRAPER SIMULASI MARKET (SKENARIO 2) ====
app.get('/api/harga-pasar', (req, res) => {
    const today = new Date();
    const seed = today.getFullYear() + today.getMonth() + today.getDate(); // Fixed harian
    
    const basePrices = {
        bawang_merah: 28000,
        bawang_putih: 35000,
        kentang: 12000,
        jahe: 25000
    };

    const pseudoRandom = (min, max, offset) => {
        const x = Math.sin(seed + offset) * 10000;
        return Math.floor((x - Math.floor(x)) * (max - min + 1)) + min;
    };

    const markets = ['kabanjahe', 'berastagi', 'siantar', 'samosir'];
    const commodities = [
        { id: 'bawang_merah', nama: '🧅 Bawang Merah' },
        { id: 'bawang_putih', nama: '🧄 Bawang Putih' },
        { id: 'kentang', nama: '🥔 Kentang Granola' },
        { id: 'jahe', nama: '🫚 Jahe Merah' }
    ];

    let result = [];
    commodities.forEach((c, i) => {
        let prices = [];
        let trendScore = pseudoRandom(-2, 2, i); 
        let base = basePrices[c.id] + (trendScore * 1000); 
        
        markets.forEach((m, j) => {
             let dist = pseudoRandom(-1500, 2000, i + j);
             // Pastikan kelipatan 500
             prices.push(Math.round((base + dist)/500)*500); 
        });

        // Hitung rata-rata regional
        const avg = Math.floor(prices.reduce((a,b)=>a+b, 0) / prices.length);
        let trendStr = '■ Stabil', tendClass = 'tend-flat';
        if(trendScore > 0) { trendStr = '▲ Naik'; tendClass = 'tend-up'; }
        if(trendScore < 0) { trendStr = '▼ Turun'; tendClass = 'tend-down'; }

        result.push({ ...c, prices, avgPrice: avg, trend: trendStr, tendClass });
    });

    res.json(result);
});

io.on('connection', (socket) => {
    socket.emit('status', { message: 'Connected to Web Dashboard successfully' });
    socket.emit('device_status', { deviceId: 'ESP32', status: latestDeviceStatus });

    // ++ TANGKAP PERINTAH KENDALI DARI BROWSER ++
    socket.on('toggle_device', (data) => {
        const payload = data.state ? 'ON' : 'OFF';
        const topic = PREFIX + 'control/' + data.device;
        mqttClient.publish(topic, payload);
        console.log(`[ACTION] Mengirim Kendali MQTT -> Topik: ${topic} : Payload: ${payload}`);
        if (data.device === 'pompa') latestPompa = data.state ? 1 : 0;
        if (data.device === 'lampu') latestLampu = data.state ? 1 : 0;
        // Kirim konfirmasi balik ke UI semua client
        io.emit('device_state_update', { device: data.device, state: data.state });
    });
});

http.listen(WEB_PORT, () => {
    console.log(`Web Dashboard is running at http://localhost:${WEB_PORT}`);
});

const mqttClient = mqtt.connect('ws://broker.hivemq.com:8000/mqtt'); // Menggunakan WebSockets untuk menembus Firewall Wi-Fi Publik
const PREFIX = 'antigrafity_iot_dashboard_123/';

mqttClient.on('connect', () => {
    mqttClient.subscribe(PREFIX + 'sensor/#');
    mqttClient.subscribe(PREFIX + 'device/status');
});

mqttClient.on('message', function (topic, payload) {
    const dataString = payload.toString();
    const cleanTopic = topic.replace(PREFIX, '');
    
    if (cleanTopic === 'device/status') {
        latestDeviceStatus = dataString;
        io.emit('device_status', { deviceId: 'ESP32', status: dataString });
        return;
    }

    if(cleanTopic === 'sensor/temperature') {
        latestTemp = parseFloat(dataString);
        if (latestDeviceStatus !== 'online') {
            latestDeviceStatus = 'online';
            io.emit('device_status', { deviceId: 'ESP32', status: 'online' });
        }
    }
    if(cleanTopic === 'sensor/humidity') latestHum = parseFloat(dataString);
    if(cleanTopic === 'sensor/light') latestLight = parseFloat(dataString);
    
    io.emit('mqtt_data', { topic: cleanTopic, payload: dataString, timestamp: new Date().toISOString() });
});
