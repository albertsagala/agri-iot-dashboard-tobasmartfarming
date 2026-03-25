const socket = io();

// DOM Elements
const socketDot = document.getElementById('socket-dot');
const socketStatus = document.getElementById('socket-status');
const timeRangeSelect = document.getElementById('timeRange');

Chart.defaults.font.family = "'Outfit', 'Inter', sans-serif";

function buildChart(ctxId, label, color, bgColor) {
    const ctx = document.getElementById(ctxId).getContext('2d');
    return new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [
                { label, data: [], borderColor: color, backgroundColor: bgColor, borderWidth: 3, pointRadius: 0, fill: true, tension: 0.3 }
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
}

const tempChart = buildChart('tempChart', 'Suhu Udara (°C)', '#ea580c', 'rgba(234, 88, 12, 0.1)');
const humChart  = buildChart('humChart', 'Kelembapan (%)', '#3b82f6', 'rgba(59, 130, 246, 0.1)');
const lightChart = buildChart('lightChart', 'Intensitas Cahaya (lx)', '#facc15', 'rgba(250, 204, 21, 0.1)');

function buildStepChart(ctxId, label, color, bgColor) {
    const ctx = document.getElementById(ctxId).getContext('2d');
    return new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{ label, data: [], borderColor: color, backgroundColor: bgColor, borderWidth: 3, pointRadius: 0, fill: true, stepped: true }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'top', labels: { color: '#453a33', font: { weight: '600' } } } },
            scales: {
                x: { ticks: { color: '#8a7d74', maxTicksLimit: 10 }, grid: { display: false } },
                y: { min: -0.1, max: 1.1, ticks: { color: '#8a7d74', stepSize: 1, callback: function(v) { return v === 1 ? 'ON' : 'OFF'; } }, grid: { color: 'rgba(0,0,0,0.05)' } }
            },
            animation: false
        }
    });
}

const pompaChart = buildStepChart('pompaChart', 'Status Pompa Irigasi', '#10b981', 'rgba(16, 185, 129, 0.1)');
const lampuChart = buildStepChart('lampuChart', 'Status Lampu Pemanas', '#ec4899', 'rgba(236, 72, 153, 0.1)');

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

// ==== HISTORICAL DATA LOADER (DYNAMODB) ====
async function loadHistoricalData() {
    const range = timeRangeSelect.value;
    try {
        const res = await fetch('/api/sensors?range=' + range);
        const data = await res.json();
        
        tempChart.data.labels = []; tempChart.data.datasets[0].data = [];
        humChart.data.labels = []; humChart.data.datasets[0].data = [];
        lightChart.data.labels = []; lightChart.data.datasets[0].data = [];
        pompaChart.data.labels = []; pompaChart.data.datasets[0].data = [];
        lampuChart.data.labels = []; lampuChart.data.datasets[0].data = [];

        data.forEach(row => {
            const timeLabel = formatDateLabel(row.timestamp);
            tempChart.data.labels.push(timeLabel); tempChart.data.datasets[0].data.push(row.temp);
            humChart.data.labels.push(timeLabel); humChart.data.datasets[0].data.push(row.hum);
            lightChart.data.labels.push(timeLabel); lightChart.data.datasets[0].data.push(row.light);
            pompaChart.data.labels.push(timeLabel); pompaChart.data.datasets[0].data.push(row.pompa);
            lampuChart.data.labels.push(timeLabel); lampuChart.data.datasets[0].data.push(row.lampu);
        });

        if (data.length > 0) {
            const lr = data[data.length - 1];
            lastPompa = lr.pompa; lastLampu = lr.lampu;
            if(document.getElementById('relayPompa')) document.getElementById('relayPompa').checked = (lastPompa === 1);
            if(document.getElementById('relayLampu')) document.getElementById('relayLampu').checked = (lastLampu === 1);
        }

        tempChart.update(); humChart.update(); lightChart.update(); pompaChart.update(); lampuChart.update();
    } catch(err) {
        console.error("Gagal mengambil histori DynamoDB:", err);
    }
}

// ==== MSN STYLE DYNAMIC CLOCK & GREETING ====
function updateClock() {
    const now = new Date();
    const hours = now.getHours();
    let msg = 'Selamat Malam 🌙';
    if(hours >= 5 && hours < 11) msg = 'Selamat Pagi ⛅';
    else if(hours >= 11 && hours < 15) msg = 'Selamat Siang ☀️';
    else if(hours >= 15 && hours < 18) msg = 'Selamat Sore 🌅';

    const tString = now.toLocaleTimeString('id-ID') + ' WIB';
    const greetEl = document.getElementById('greeting-msg');
    const timeEl = document.getElementById('greeting-time');
    if(greetEl && timeEl) {
        greetEl.innerText = msg;
        timeEl.innerText = tString;
    }
}
setInterval(updateClock, 1000);
updateClock();


document.addEventListener('DOMContentLoaded', () => {
    loadHistoricalData();
    loadWeatherForecast();
    loadAktivitas();
    loadMarketPrices();
});

// ==== WEATHER OPEN-METEO ====
async function loadWeatherForecast() {
    const weatherContainer = document.getElementById('weatherContainer');
    const lat = 2.6, lon = 98.8; // Toba Coordinates
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=weathercode,temperature_2m_max,precipitation_probability_max&timezone=Asia%2FJakarta`;
    try {
        const res = await fetch(url);
        const json = await res.json();
        weatherContainer.innerHTML = '';
        const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
        
        function getWeatherEmoji(code) {
            if([0].includes(code)) return '☀️'; 
            if([1,2,3].includes(code)) return '⛅'; 
            if([45,48].includes(code)) return '🌫️'; 
            if([51,53,55,56,57].includes(code)) return '🌦️'; 
            if([61,63,65,66,67].includes(code)) return '🌧️'; 
            if([80,81,82,95,96,99].includes(code)) return '⛈️'; 
            return '☁️';
        }

        json.daily.time.forEach((timeStr, index) => {
            const dateObj = new Date(timeStr);
            const dayName = index === 0 ? "Hari Ini" : days[dateObj.getDay()];
            const dateFormatted = `${dateObj.getDate()} / ${dateObj.getMonth()+1}`;
            
            weatherContainer.innerHTML += `
                <div class="weather-item">
                    <div class="w-day">${dayName}</div>
                    <div class="w-date">${dateFormatted}</div>
                    <div class="w-icon">${getWeatherEmoji(json.daily.weathercode[index])}</div>
                    <div class="w-temp">${json.daily.temperature_2m_max[index].toFixed(1)}°</div>
                    <div class="w-rain">💧 ${json.daily.precipitation_probability_max[index]}%</div>
                </div>
            `;
        });
    } catch(err) {
        weatherContainer.innerHTML = '<div class="empty-msg">Gagal mengambil data cuaca Satelit.</div>';
    }
}


// ==== REALTIME SOCKET ====
let lastTemp = null, lastHum = null, lastLight = null, lastPompa = 0, lastLampu = 0;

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

    const tCard = document.getElementById('temp-card');
    const hCard = document.getElementById('hum-card');
    const ticker = document.getElementById('newsTicker');

    if (data.topic === 'sensor/temperature') { 
        lastTemp = val; updateMetric('temp-value', val.toFixed(1), '°C'); 
        if(val > 30) { 
            tCard.classList.add('alert-danger'); 
            ticker.innerText = `🚨 ALARM: Suhu Kebun Panas Kritis (${val}°C)! Harap redupkan lampu pemanas atau siram irigasi!`;
        } else { 
            tCard.classList.remove('alert-danger'); 
        }
    } 
    else if (data.topic === 'sensor/humidity') { 
        lastHum = val; updateMetric('hum-value', val.toFixed(1), '%'); 
        if(val < 45) { 
            hCard.classList.add('alert-danger'); 
            ticker.innerText = `🚨 ALARM: Kelembapan Tanah Sangat Kering (${val}%)! Segera hidupkan Pompa Irigasi di Panel Kendali Sekarang!`;
        } else { 
            hCard.classList.remove('alert-danger'); 
        }
    }
    else if (data.topic === 'sensor/light') { lastLight = val; updateMetric('light-value', val.toFixed(1), 'lx'); }

    if (lastTemp && lastHum && lastLight) {
        const labels = tempChart.data.labels;
        if (labels.length === 0 || labels[labels.length - 1] !== timeLabel) {
            tempChart.data.labels.push(timeLabel); tempChart.data.datasets[0].data.push(lastTemp);
            humChart.data.labels.push(timeLabel); humChart.data.datasets[0].data.push(lastHum);
            lightChart.data.labels.push(timeLabel); lightChart.data.datasets[0].data.push(lastLight);
            pompaChart.data.labels.push(timeLabel); pompaChart.data.datasets[0].data.push(lastPompa);
            lampuChart.data.labels.push(timeLabel); lampuChart.data.datasets[0].data.push(lastLampu);

             if (labels.length > 100 && timeRangeSelect.value === '1h') {
                 tempChart.data.labels.shift(); tempChart.data.datasets[0].data.shift();
                 humChart.data.labels.shift(); humChart.data.datasets[0].data.shift();
                 lightChart.data.labels.shift(); lightChart.data.datasets[0].data.shift();
                 pompaChart.data.labels.shift(); pompaChart.data.datasets[0].data.shift();
                 lampuChart.data.labels.shift(); lampuChart.data.datasets[0].data.shift();
             }
            tempChart.update(); humChart.update(); lightChart.update(); pompaChart.update(); lampuChart.update();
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


// ==== AKTIVITAS KE AWS DYNAMODB & ADMIN PANEL ====
let currentAdminPassword = '';

function unlockAdmin() {
    const pwdInput = document.getElementById('adminPassword').value;
    if(pwdInput === '') { alert('Masukkan password admin!'); return; }
    // Asumsikan admin untuk kemudahan UI test (validasi sebenarnya ada di Backend)
    currentAdminPassword = pwdInput;
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('postForm').style.display = 'flex';
}

const form = document.getElementById('postForm');
const fileInput = document.getElementById('postImage');

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('submitBtn');
    submitBtn.innerText = 'Mengunggah ke AWS...';

    const formData = new FormData();
    formData.append('judul', document.getElementById('postJudul').value);
    formData.append('deskripsi', document.getElementById('postDesc').value);
    formData.append('password', currentAdminPassword); // Kirim password ke server Auth
    if(fileInput.files[0]) formData.append('foto', fileInput.files[0]);

    try {
        const response = await fetch('/api/aktivitas', { method: 'POST', body: formData });
        const resData = await response.json();
        
        if (!response.ok) {
            alert(resData.error || 'Terjadi kesalahan, pastikan Password Admin anda Benar!');
            // Kunci ulang otomatis jika pasword salah
            if(response.status === 401) {
                document.getElementById('loginOverlay').style.display = 'flex';
                document.getElementById('postForm').style.display = 'none';
                document.getElementById('adminPassword').value = '';
                currentAdminPassword = '';
            }
        } else {
            alert('Sukses menyimpan aktivitas!');
            form.reset();
            await loadAktivitas(); 
        }
    } catch(err) {
        alert("Gagal mem-posting aktivitas Server Offline!");
    }
    submitBtn.innerText = 'Simpan secara Permanen';
});

// Array Penyimpanan Global Aktivitas
let globalAktivitasFeed = [];

async function loadAktivitas() {
    const feed = document.getElementById('feedContainer');
    const dbMini = document.getElementById('dashboardActivityContainer');
    const ticker = document.getElementById('newsTicker');

    try {
        const res = await fetch('/api/aktivitas');
        const rows = await res.json();
        
        feed.innerHTML = ''; dbMini.innerHTML = '';
        
        if (rows.length === 0) {
            feed.innerHTML = '<div class="empty-msg">Belum ada aktivitas. Silahkan tulis aktivitas admin.</div>';
            dbMini.innerHTML = '<div class="empty-msg">Belum ada aktivitas.</div>';
            ticker.innerText = 'Belum ada data aktivitas perkebunan.';
            return;
        }

        globalAktivitasFeed = rows; // Simpan untuk referensi klik Modal

        // Ticker Text & Mini Dashboard (Top 3)
        let tickerMsg = "🔥🔥 BERITA TERBARU: ";
        let limit = Math.min(3, rows.length);
        
        for(let i = 0; i < limit; i++) {
            const p = rows[i];
            const dStr = new Date(p.timestamp).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
            
            // Masukkan Judul ke News Ticker (1 Data terbaru)
            if(i === 0) tickerMsg += `${p.judul} (${dStr}) — ${p.deskripsi.substring(0, 50)}... `;
            
            // Masukkan ke Dashboard Right Column
            dbMini.innerHTML += `
                <div class="mini-act-card" style="cursor: pointer" onclick="showActivityDetail(${i})">
                    <div class="mini-judul">${p.judul || 'Tanpa Judul'}</div>
                    <div class="mini-date">📅 ${dStr}</div>
                </div>
            `;
        }
        ticker.innerText = tickerMsg;

        // Render seluruh feed dalam Grid Masonry
        rows.forEach((post, i) => {
            const dateStr = new Date(post.timestamp).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
            
            /* Magic AI Placeholder Fallback: onerror akan menutupi link Unsplash malfungsi */
            let imgHTML = post.image_url ? `<img src="${post.image_url}" class="post-img" onerror="this.src='/activity_placeholder.png'" />` : '';
            
            feed.innerHTML += `
                <div class="post-card" style="cursor: pointer" onclick="showActivityDetail(${i})">
                    ${imgHTML}
                    <div class="post-content-wrap">
                        <div class="post-title">${post.judul || 'Tanpa Judul'}</div>
                        <div class="post-date">📅 ${dateStr}</div>
                        <div class="post-text">${post.deskripsi}</div>
                        <button class="btn-readmore">Lihat Rincian &rarr;</button>
                    </div>
                </div>
            `;
        });
    } catch(err) {
        feed.innerHTML = '<div class="empty-msg" style="color:var(--orange-primary)">Gagal mengambil data KMS Aktivitas...</div>';
    }
}

// Handler Pembukaan Modal Rincian
function showActivityDetail(index) {
    const post = globalAktivitasFeed[index];
    if(!post) return;
    
    document.getElementById('modal-title').innerText = post.judul || 'Tanpa Judul';
    const dateStr = new Date(post.timestamp).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' });
    document.getElementById('modal-date').innerText = '📅 ' + dateStr;
    document.getElementById('modal-desc').innerText = post.deskripsi;
    
    const imgEl = document.getElementById('modal-img');
    if(post.image_url) {
        imgEl.src = post.image_url;
        imgEl.style.display = 'block';
    } else {
        imgEl.style.display = 'none';
        imgEl.src = '';
    }
    
    document.getElementById('activityModal').style.display = 'flex';
}

function closeActivityModal() {
    document.getElementById('activityModal').style.display = 'none';
}

// ==== KENDALI PERANGKAT JARAK JAUH (ACTUATOR) ====
function toggleDevice(device, isChecked) {
    socket.emit('toggle_device', { device: device, state: isChecked });
}

// Sinkronisasi status Switch jika alat dikendalikan dari HP / browser client lain
socket.on('device_state_update', (data) => {
    if(data.device === 'pompa' && document.getElementById('relayPompa')) {
        document.getElementById('relayPompa').checked = data.state;
        lastPompa = data.state ? 1 : 0;
    }
    if(data.device === 'lampu' && document.getElementById('relayLampu')) {
        document.getElementById('relayLampu').checked = data.state;
        lastLampu = data.state ? 1 : 0;
    }
});


// Helper Format Rupiah (Pindah Keluar Agar Reusable)
const formatRp = (angka) => 'Rp ' + angka.toLocaleString('id-ID');

// ==== ALGORITMA KALKULATOR CUAN PERTANIAN ====
function calculateCuan() {
    const elKmod = document.getElementById('calcKomoditas');
    const elTon = document.getElementById('calcTonase');
    const elMod = document.getElementById('calcModal');
    if(!elKmod || !elTon || !elMod) return;

    const hargaPerKg = parseFloat(elKmod.value) || 0;
    const tonase = parseFloat(elTon.value) || 0;
    const modal = parseFloat(elMod.value) || 0;

    // 1 Ton = 1000 Kg
    const pendapatanKotor = tonase * 1000 * hargaPerKg;
    const netProfit = pendapatanKotor - modal;

    document.getElementById('resKotor').textContent = formatRp(pendapatanKotor);
    document.getElementById('resBersih').textContent = formatRp(netProfit);

    // Dynamic color indicator (Merah jika minus/rugi)
    const boxBersih = document.getElementById('resBersih').parentElement;
    if(netProfit < 0) {
        boxBersih.style.background = 'linear-gradient(135deg, #ef4444, #b91c1c)';
    } else {
        boxBersih.style.background = 'var(--orange-gradient)';
    }
}

// ==== APP LOAD: BURSA HARGA PASAR DINAMIS ====
async function loadMarketPrices() {
    try {
        const res = await fetch('/api/harga-pasar');
        const data = await res.json();
        const tbody = document.getElementById('marketTableBody');
        const ddlCalc = document.getElementById('calcKomoditas');
        
        tbody.innerHTML = '';
        ddlCalc.innerHTML = '';

        data.forEach((row, i) => {
            // Render Baris Tabel
            tbody.innerHTML += `
                <tr>
                    <td><div class="com-flex"><b>${row.nama}</b></div></td>
                    <td>${formatRp(row.prices[0])} / Kg</td>
                    <td>${formatRp(row.prices[1])} / Kg</td>
                    <td>${formatRp(row.prices[2])} / Kg</td>
                    <td>${formatRp(row.prices[3])} / Kg</td>
                    <td class="${row.tendClass}">${row.trend}</td>
                </tr>
            `;

            // Render opsi Dropdown Kalkulator dgn Harga Rata-Rata
            ddlCalc.innerHTML += `<option value="${row.avgPrice}" ${i===0 ? 'selected' : ''}>${row.nama} (Avg: ${formatRp(row.avgPrice)}/Kg)</option>`;
        });

        calculateCuan(); // Hitung ulang berdasarkan harga yg baru diload
    } catch (e) {
        console.error('Gagal mengambil Harga Scraper', e);
    }
}
