/*
 * Module kết nối MQTT Broker (EMQX WebSocket) và gửi lệnh điều khiển ESP32
 */
let client = null;

function baseTopic() {
  return document.getElementById('topicBase').value.trim().replace(/\/$/, '');
}

function connectMqtt() {
  if (client) { try { client.end(true); } catch (e) {} }
  const url = document.getElementById('brokerUrl').value;
  const bp = document.getElementById('brokerPill');
  bp.textContent = '● Broker: Đang kết nối...';
  bp.style.color = 'var(--warn)';

  client = mqtt.connect(url, { clientId: 'web_ictu_' + Math.random().toString(16).slice(2, 8) });
  client.on('connect', () => {
    bp.textContent = '● Broker: Đã kết nối EMQX';
    bp.style.color = 'var(--ok)';
    document.getElementById('oledNet').textContent = 'MQTT:OK';
    const b = baseTopic();
    client.subscribe([b + '/status', b + '/lwt'], (err) => {
      if (!err) addLogEntry('sys', `Đã kết nối Broker EMQX và theo dõi topic (${b})`, `SUB ${b}/status & ${b}/lwt`);
    });
  });

  client.on('error', (err) => {
    bp.textContent = '● Broker: Lỗi kết nối';
    bp.style.color = 'var(--err)';
    document.getElementById('oledNet').textContent = 'MQTT:--';
    addLogEntry('err', 'Lỗi kết nối Broker: ' + err.message, 'ERROR: ' + err.message);
  });

  client.on('message', (topic, payload) => {
    const msg = payload.toString();
    const b = baseTopic();
    if (topic === b + '/lwt') {
      const dp = document.getElementById('devPill');
      const online = (msg.trim() === 'online');
      dp.textContent = online ? '● Thiết bị ESP32 (LWT): Online' : '● Thiết bị ESP32 (LWT): Offline';
      dp.style.color = online ? 'var(--ok)' : 'var(--err)';
      document.getElementById('lwtInfo').textContent = online ? 'LWT: Online' : 'LWT: Offline';
      addLogEntry(online ? 'lwt' : 'err',
        online ? 'ESP32 vừa kết nối trực tuyến (Online)' : 'ESP32 mất kết nối / tắt nguồn (Offline)',
        `LWT [${topic}] -> ${msg}`);
      return;
    }

    if (topic === b + '/status') {
      try {
        const d = JSON.parse(msg);
        updateUI(d);
        const airLabel = d.fault > 0 ? 'Lỗi phần cứng' : (d.dust < 35 ? 'Không khí sạch' : (d.dust < 115 ? 'Trung bình' : 'Ô nhiễm cao'));
        const sensorTxt = d.fault === 1 ? 'Cảnh báo: Đứt dây / thấp áp'
          : (d.fault === 2 ? 'Cảnh báo: Quá áp cảm biến' : 'Cảm biến OK');
        const rssiTxt = (d.rssi !== undefined) ? ` • Wi-Fi: ${d.rssi} dBm` : '';
        const readable = `Bụi: ${Number(d.dust).toFixed(1)} µg/m³ (${airLabel}) • Vo=${Number(d.vo).toFixed(2)} V • Quạt: ${d.fan}% (${d.mode}) • ${sensorTxt}${rssiTxt}`;
        addLogEntry(d.fault > 0 ? 'err' : 'rx', readable, `RX [${topic}] ${msg}`);
      } catch (e) {}
    }
  });
}

function sendCmd(mode, fan) {
  if (!client || !client.connected) return alert('Chưa kết nối tới MQTT Broker!');
  const obj = { mode };
  if (fan !== null) obj.fan = parseInt(fan, 10);
  const payload = JSON.stringify(obj);
  const t = baseTopic() + '/cmd';
  client.publish(t, payload);
  const readable = (fan !== null)
    ? `Chuyển sang Chỉnh tay (MAN) và đặt quạt ${fan}%`
    : `Chuyển chế độ sang ${mode === 'AUTO' ? 'Tự động (AUTO)' : 'Chỉnh tay (MAN)'}`;
  addLogEntry('tx', readable, `TX [${t}] ${payload}`);
}

function pressVirtualKey(k) {
  if (k === 'MODE') sendCmd(lastMode === 'AUTO' ? 'MAN' : 'AUTO', null);
  else if (k === 'UP') sendCmd('MAN', Math.min(100, (lastFan === 0 ? 40 : lastFan + 10)));
  else if (k === 'DOWN') sendCmd('MAN', (lastFan <= 40 ? 0 : lastFan - 10));
}

function resetDashboard() {
  if (typeof resetVirtualEspState === 'function') resetVirtualEspState();
  clearChart();
  clearLogs();
  if (client && client.connected) sendCmd('AUTO', null);
}

window.addEventListener('DOMContentLoaded', () => {
  drawChart();
  connectMqtt();
});
