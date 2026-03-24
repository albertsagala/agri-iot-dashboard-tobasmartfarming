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

// ======================================
// 1. AWS DYNAMODB CONFIGURATION
// ======================================
const AWS_REGION = process.env.AWS_REGION || 'ap-southeast-1';
const DYNAMODB_TABLE = process.env.DYNAMODB_TABLE || 'SensorData';

let docClient;
try {
    const client = new DynamoDBClient({ region: AWS_REGION });
    docClient = DynamoDBDocumentClient.from(client);
    console.log("AWS DynamoDB Client Initialized.");
} catch(err) {
    console.error("AWS Configuration Error! Check your .env file.");
}


// ======================================
// 2. JURNAL PERTANIAN (LOCAL JSON)
// ======================================
const dbPath = path.join(__dirname, 'database.json');
if (!fs.existsSync(dbPath)) fs.writeFileSync(dbPath, JSON.stringify({ posts: [] }));
function getDB() { try { return JSON.parse(fs.readFileSync(dbPath, 'utf8')); } catch(e) { return { posts: [] }; } }
function saveDB(data) { fs.writeFileSync(dbPath, JSON.stringify(data, null, 2)); }

app.use(express.static('public'));
app.use(express.json());

const uploadDir = path.join(__dirname, 'public/uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({ dest: 'public/uploads/' });


// ======================================
// REST API ENDPOINTS
// ======================================

app.post('/api/posts', upload.single('foto'), (req, res) => {
    const desc = req.body.deskripsi || '';
    const fileUrl = req.file ? '/uploads/' + req.file.filename : null;
    const dbData = getDB();
    const newPost = { id: Date.now(), deskripsi: desc, image_url: fileUrl, timestamp: new Date().toISOString() };
    if (!dbData.posts) dbData.posts = [];
    dbData.posts.unshift(newPost);
    saveDB(dbData);
    res.json({ msg: 'Berhasil diposting!', post: newPost });
});

app.get('/api/posts', (req, res) => { res.json(getDB().posts || []); });

// [GET] History Sensor dari AWS DYNAMODB
app.get('/api/sensors', async (req, res) => {
    const range = req.query.range || '1h'; // 1h, 3h, 24h, 3d, 7d
    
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
        
        // Format ke standar yang diharapkan frontend (app.js)
        const mappedData = result.Items.map(item => ({
            timestamp: item.isoDate,
            temp: item.temperature,
            hum: item.humidity,
            light: item.light
        }));

        res.json(mappedData);
    } catch (err) {
        console.error("AWS DynamoDB Query Error:", err.message);
        res.status(500).json([]); // Fallback Kosong
    }
});


// ======================================
// MQTT & AWS WRITE CRONJOB
// ======================================
let latestTemp = null, latestHum = null, latestLight = null, latestDeviceStatus = 'Menunggu Alat...';

// Skema Ingestion ke DynamoDB tiap 10 detik
setInterval(async () => {
    if (latestTemp !== null && latestHum !== null && latestLight !== null && docClient) {
        try {
            await docClient.send(new PutCommand({
                TableName: DYNAMODB_TABLE,
                Item: {
                    device_id: 'ESP32_Kehutanan_Node1',   // Partition Key
                    timestamp: Date.now(),                // Sort Key (Number)
                    temperature: latestTemp,
                    humidity: latestHum,
                    light: latestLight,
                    isoDate: new Date().toISOString()     // Waktu asli ISO string
                }
            }));
        } catch (error) {
            console.error("AWS DynamoDB Insert Error:", error.message);
        }
    }
}, 10000); 

io.on('connection', (socket) => {
    socket.emit('status', { message: 'Connected to Web Dashboard successfully' });
    socket.emit('device_status', { deviceId: 'ESP32', status: latestDeviceStatus });
});

http.listen(WEB_PORT, () => {
    console.log(`Web Dashboard is running at http://localhost:${WEB_PORT}`);
});

// Koneksi HiveMQ Publik
const mqttClient = mqtt.connect('mqtt://broker.hivemq.com:1883');
const PREFIX = 'antigrafity_iot_dashboard_123/';

mqttClient.on('connect', () => {
    console.log('Backend connected to HiveMQ Cloud Broker!');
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
