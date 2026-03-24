const socket = io();

// DOM Elements
const socketDot = document.getElementById('socket-dot');
const socketStatus = document.getElementById('socket-status');
const humValue = document.getElementById('hum-value');
const tempValue = document.getElementById('temp-value');
const lightValue = document.getElementById('light-value');
const latestLog = document.getElementById('latest-log');
const timeRangeSelect = document.getElementById('timeRange');
const gaugeLabel = document.getElementById('gauge-label');

Chart.defaults.font.family = "'Outfit', 'Inter', sans-serif";

// MAIN CHART (COMBINED 3 LINES)
const mainCtx = document.getElementById('mainChart').getContext('2d');
const mainChart = new Chart(mainCtx, {
    type: 'line',
    data: {
        labels: [],
        datasets: [
            { label: 'Suhu (°C)', data: [], borderColor: '#ea580c', backgroundColor: 'rgba(234, 88, 12, 0.1)', borderWidth: 3, pointRadius: 0, fill: true, tension: 0.3 },
            { label: 'Kelembapan (%)', data: [], borderColor: '#3b82f6', backgroundColor: 'rgba(59, 130, 246, 0.1)', borderWidth: 3, pointRadius: 0, fill: false, tension: 0.3 },
            { label: 'Cahaya (lx x0.1)', data: [], borderColor: '#facc15', backgroundColor: 'rgba(250, 204, 21, 0.1)', borderWidth: 3, pointRadius: 0, fill: false, tension: 0.3 }
        ]
    },
    options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { color: '#453a33', font: { weight: '600' } } } },
        scales: {
            x: { ticks: { color: '#8a7d74', maxTicksLimit: 10 }, grid: { display: false } },
            y: { ticks: { color: '#8a7d74' }, grid: { color: 'rgba(0,0,0,0.05)' } }
        },
        animation: false
    }
});

// GAUGE CHART (DOUGHNUT)
const gaugeCtx = document.getElementById('gaugeChart').getContext('2d');
const gaugeChart = new Chart(gaugeCtx, {
    type: 'doughnut',
    data: {
        labels: ['Panas', 'Sisa'],
        datasets: [{
            data: [0, 100],
            backgroundColor: ['#f59e0b', '#f9f8f6'],
            borderWidth: 0,
            circumference: 180,
            rotation: 270,
        }]
    },
    options: {
        responsive: true, maintainAspectRatio: false,
        cutout: '75%',
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        animation: { duration: 1000, easing: 'easeOutBounce' }
    }
});

function updateGauge(temp) {
    // Asumsi bahaya di atas 50 derajat celcius, dan min 0.
    let percentage = (temp / 50) * 100;
    if(percentage > 100) percentage = 100;
    if(percentage < 0) percentage = 0;
    
    gaugeChart.data.datasets[0].data = [percentage, 100 - percentage];
    gaugeChart.update();
    gaugeLabel.innerText = temp.toFixed(1);
}

// UTILS
function updateMetric(elementId, value, postfix) {
    const el = document.getElementById(elementId);
    el.innerText = `${value} ${postfix}`;
    el.classList.remove('flash-update'); void el.offsetWidth; el.classList.add('flash-update');
}

function formatDateLabel(isoString) {
    const d = new Date(isoString);
    return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
}


// ==== HISTORICAL DATA LOADER ====
async function loadHistoricalData() {
    const range = timeRangeSelect.value;
    try {
        const res = await fetch('/api/sensors?range=' + range);
        const data = await res.json();
        
        mainChart.data.labels = []; 
        mainChart.data.datasets[0].data = [];
        mainChart.data.datasets[1].data = [];
        mainChart.data.datasets[2].data = [];

        data.forEach(row => {
            const timeLabel = formatDateLabel(row.timestamp);
            mainChart.data.labels.push(timeLabel);
            mainChart.data.datasets[0].data.push(row.temp);
            mainChart.data.datasets[1].data.push(row.hum);
            mainChart.data.datasets[2].data.push(row.light ? (row.light / 10) : 0); // Scale down lux for combined view graph
        });

        mainChart.update();
    } catch(err) {
        console.error("Gagal mengambil histori:", err);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    loadHistoricalData();
    loadPosts();
});


// ==== REALTIME SOCKET ====
let lastTemp = null, lastHum = null, lastLight = null;

socket.on('connect', () => { socketDot.classList.add('connected'); socketStatus.innerText = 'Tersambung'; });
socket.on('disconnect', () => { socketDot.classList.remove('connected'); socketStatus.innerText = 'Terputus'; });

socket.on('device_status', (data) => {
    const log = document.getElementById('latest-log');
    if (data.status === 'online') { log.innerText = 'Status: Sinkronisasi Aktif 🟢'; }
    else if (data.status === 'offline') { log.innerText = 'Status: Alat Terputus 🔴'; }
    else { log.innerText = `Status: ${data.status}`; }
});

socket.on('mqtt_data', (data) => {
    let val = parseFloat(data.payload);
    const timeLabel = formatDateLabel(data.timestamp);

    if (data.topic === 'sensor/temperature') { 
        lastTemp = val; 
        updateMetric('temp-value', val.toFixed(1), '°C'); 
        updateGauge(val);
    } 
    else if (data.topic === 'sensor/humidity') { 
        lastHum = val; 
        updateMetric('hum-value', val.toFixed(1), '%'); 
    }
    else if (data.topic === 'sensor/light') { 
        lastLight = val; 
        updateMetric('light-value', val.toFixed(1), 'lx'); 
    }

    if (lastTemp && lastHum && lastLight) {
        const labels = mainChart.data.labels;
        if (labels.length === 0 || labels[labels.length - 1] !== timeLabel) {
            mainChart.data.labels.push(timeLabel);
            mainChart.data.datasets[0].data.push(lastTemp);
            mainChart.data.datasets[1].data.push(lastHum);
            mainChart.data.datasets[2].data.push(lastLight / 10);

             if (labels.length > 100 && timeRangeSelect.value === '1h') {
                 mainChart.data.labels.shift(); 
                 mainChart.data.datasets.forEach(ds => ds.data.shift());
             }
            mainChart.update(); 
        }
    }
});


// ==== TAB SWITCHING SPA ====
function switchTab(tabId, el) {
    document.querySelectorAll('.tab-content').forEach(div => div.style.display = 'none');
    document.getElementById(tabId + '-section').style.display = 'block';
    
    document.querySelectorAll('.nav-links li').forEach(li => li.classList.remove('active'));
    el.classList.add('active');
}


// ==== JURNAL PERTANIAN ====
const form = document.getElementById('postForm');
const fileInput = document.getElementById('postImage');

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('submitBtn');
    submitBtn.innerText = 'Mengunggah...';

    const formData = new FormData();
    formData.append('deskripsi', document.getElementById('postDesc').value);
    if(fileInput.files[0]) formData.append('foto', fileInput.files[0]);

    try {
        await fetch('/api/posts', { method: 'POST', body: formData });
        form.reset();
        await loadPosts(); 
    } catch(err) {
        alert("Gagal mem-posting jurnal!");
    }
    submitBtn.innerText = 'Kirim Publikasi';
});

async function loadPosts() {
    const feed = document.getElementById('feedContainer');
    try {
        const res = await fetch('/api/posts');
        const rows = await res.json();
        feed.innerHTML = '';
        
        if (rows.length === 0) {
            feed.innerHTML = '<div class="empty-msg">Belum ada jurnal pertanian. Mulai ceritakan panen Anda!</div>';
            return;
        }

        rows.forEach(post => {
            const dateStr = new Date(post.timestamp).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
            let imgHTML = post.image_url ? `<img src="${post.image_url}" class="post-img" />` : '';
            
            feed.innerHTML += `
                <div class="post-card">
                    <div class="post-date">📅 ${dateStr}</div>
                    <div class="post-text">${post.deskripsi}</div>
                    ${imgHTML}
                </div>
            `;
        });
    } catch(err) {
        feed.innerHTML = '<div class="empty-msg" style="color:var(--accent-red)">Gagal mengambil data jurnal.</div>';
    }
}
