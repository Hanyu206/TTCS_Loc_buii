/*
 * Module giao diện, đồ thị, nhật ký và xuất CSV
 */
let lastMode = 'AUTO';
let lastFan = 0;
let logShowRaw = false;
const hist = [];
const logEntries = [];

function toggleLogMode() {
  logShowRaw = !logShowRaw;
  document.getElementById('btnLogMode').textContent = logShowRaw
    ? 'Kiểu xem: JSON gốc'
    : 'Kiểu xem: Dễ đọc (Tiếng Việt)';
  renderLogs();
}

function clearLogs() {
  logEntries.length = 0;
  document.getElementById('logbox').innerHTML = '';
}

function clearChart() {
  hist.length = 0;
  document.getElementById('csvCount').textContent = '0';
  drawChart();
}

function addLogEntry(kind, readableText, rawText) {
  logEntries.push({ time: new Date().toLocaleTimeString(), kind, readableText, rawText });
  if (logEntries.length > 60) logEntries.shift();
  renderLogs();
}

function renderLogs() {
  const box = document.getElementById('logbox');
  const tagMap = {
    rx:  ['NHẬN',     'tag-rx'],
    tx:  ['GỬI LỆNH', 'tag-tx'],
    lwt: ['THIẾT BỊ', 'tag-lwt'],
    err: ['CẢNH BÁO', 'tag-err'],
    sys: ['HỆ THỐNG', 'tag-sys']
  };
  box.innerHTML = '';
  logEntries.forEach((e) => {
    const row = document.createElement('div');
    row.className = 'log-item';

    const tSpan = document.createElement('span');
    tSpan.className = 'log-time';
    tSpan.textContent = `[${e.time}]`;

    const [label, cls] = tagMap[e.kind] || tagMap.sys;
    const bSpan = document.createElement('span');
    bSpan.className = 'tag ' + cls;
    bSpan.textContent = label;

    const cSpan = document.createElement('span');
    cSpan.className = logShowRaw ? 'log-raw' : '';
    cSpan.textContent = logShowRaw ? e.rawText : e.readableText;

    row.append(tSpan, bSpan, cSpan);
    box.appendChild(row);
  });
  box.scrollTop = box.scrollHeight;
}

function updateUI(d) {
  lastMode = d.mode;
  lastFan = d.fan;
  const dustNum = Number(d.dust);
  const voNum = Number(d.vo);

  // Khối thông số đo lường
  document.getElementById('dustVal').textContent = dustNum.toFixed(1) + ' µg/m³';
  document.getElementById('fanVal').textContent = d.fan + '%';
  document.getElementById('modeVal').textContent = d.mode;
  document.getElementById('voVal').textContent = voNum.toFixed(2) + ' V';
  document.getElementById('adcVal').textContent = `V_ADC (Vo/3): ${(voNum / 3).toFixed(2)} V`;
  document.getElementById('rssiVal').textContent = `${d.rssi ?? '--'} dBm`;
  document.getElementById('modeDesc').textContent = d.mode === 'AUTO' ? 'Tự động Hysteresis' : 'Điều khiển PWM tay';
  document.getElementById('kickInfo').textContent = d.kick ? 'Đang cấp xung mồi 80%' : 'PWM 100 Hz • Q2 S8050';

  document.getElementById('btnAuto').classList.toggle('btn-active', d.mode === 'AUTO');
  document.getElementById('btnMan').classList.toggle('btn-active', d.mode === 'MAN');

  // Mặt OLED ảo & mô hình buồng lọc
  document.getElementById('oledMode').textContent = 'MOD:' + d.mode;
  document.getElementById('oledVo').textContent = `Vo: ${voNum.toFixed(2)}V`;
  document.getElementById('oledFan').textContent = `QUAT: ${d.fan}%`;
  document.getElementById('inletDustTxt').textContent = `Bụi: ${dustNum.toFixed(0)} µg/m³`;
  document.getElementById('chamberFanTxt').textContent = `PWM: ${d.fan}%`;
  document.getElementById('chamberState').textContent = d.fan > 0 ? `ĐANG LỌC (${d.fan}%)` : 'QUẠT ĐANG DỪNG';

  const fanIcon = document.getElementById('fanIcon');
  if (d.fan > 0) {
    const spd = Math.max(0.22, 1.4 - d.fan / 90);
    fanIcon.style.animation = `spin ${spd.toFixed(2)}s linear infinite`;
  } else {
    fanIcon.style.animation = 'none';
  }

  const aq = document.getElementById('airQual');
  const fv = document.getElementById('faultVal');
  const fi = document.getElementById('faultInfo');
  if (d.fault > 0) {
    aq.textContent = 'Dừng đo do lỗi mạch'; aq.style.color = 'var(--err)';
    fv.textContent = d.fault === 1 ? 'LỖI F1' : 'LỖI F2'; fv.style.color = 'var(--err)';
    fi.textContent = d.fault === 1 ? 'Đứt dây / thấp áp' : 'Quá áp / hở mass R5';
    document.getElementById('oledMain').textContent = '! LOI F' + d.fault + ' !';
    document.getElementById('oledBar').style.width = '0%';
  } else {
    fv.textContent = 'Cảm biến OK'; fv.style.color = 'var(--ok)';
    fi.textContent = 'ADC trong vùng 41..4049';
    document.getElementById('oledMain').textContent = `${dustNum.toFixed(0)} ug/m3`;
    document.getElementById('oledBar').style.width = Math.min(100, dustNum / 3) + '%';
    if (dustNum < 35) { aq.textContent = 'Không khí sạch'; aq.style.color = 'var(--ok)'; }
    else if (dustNum < 115) { aq.textContent = 'Bụi mức trung bình'; aq.style.color = 'var(--warn)'; }
    else { aq.textContent = 'Ô nhiễm bụi cao!'; aq.style.color = 'var(--err)'; }
  }

  hist.push({ t: new Date().toLocaleTimeString(), vo: voNum, dust: dustNum, fan: d.fan, mode: d.mode, fault: d.fault });
  if (hist.length > 90) hist.shift();
  document.getElementById('csvCount').textContent = hist.length;
  drawChart();
}

function drawChart() {
  const c = document.getElementById('chart'), ctx = c.getContext('2d');
  const w = c.width, h = c.height;
  ctx.fillStyle = '#040912'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#14243d'; ctx.lineWidth = 1;
  for (let y = 20; y < h - 20; y += 44) { ctx.beginPath(); ctx.moveTo(42, y); ctx.lineTo(w - 10, y); ctx.stroke(); }
  ctx.strokeStyle = '#334155'; ctx.beginPath(); ctx.moveTo(42, 14); ctx.lineTo(42, h - 22); ctx.lineTo(w - 10, h - 22); ctx.stroke();
  ctx.fillStyle = '#64748b'; ctx.font = '11px Consolas';
  ctx.fillText('300', 10, 20); ctx.fillText('150', 10, h / 2); ctx.fillText('0', 22, h - 22);
  if (hist.length < 2) return;
  const plot = (key, maxV, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
    hist.forEach((pt, i) => {
      const x = 42 + (i / Math.max(1, hist.length - 1)) * (w - 56);
      const y = (h - 22) - Math.min(1, pt[key] / maxV) * (h - 40);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  plot('dust', 300, '#38bdf8');
  plot('fan', 100, '#22c55e');
}

function exportCsv() {
  let csv = 'ThoiGian,Vo_V,Dust_ugm3,Fan_Pct,Mode,Fault\n';
  hist.forEach(x => { csv += `${x.t},${Number(x.vo).toFixed(3)},${Number(x.dust).toFixed(1)},${x.fan},${x.mode},${x.fault}\n`; });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = 'NhatKy_LocBui_MQTT.csv';
  a.click();
}
