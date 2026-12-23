/*
 * Module giả lập ESP32 Ảo trên trình duyệt (dùng để test luồng MQTT khi chưa có mạch thật)
 */
let vClient = null;
let vTimer = null;
let vMode = 'AUTO';
let vManFan = 50;
let vAutoFan = 70;
let vRawDust = 140;
let vFault = 0;

function setSimDust(val) {
  vRawDust = val;
  document.getElementById('simDustSlider').value = val;
  document.getElementById('simDustLbl').textContent = val + ' µg/m³';
  if (vClient && vClient.connected) pubVirtual();
}

function cycleVirtualFault() {
  vFault = (vFault + 1) % 3;
  const btn = document.getElementById('btnSimFault');
  if (vFault === 0) { btn.textContent = '⚠ Giả lập lỗi: Tắt'; btn.className = 'btn-amber'; }
  else if (vFault === 1) { btn.textContent = '⚠ Lỗi F1: Đứt dây'; btn.className = 'btn-red'; }
  else { btn.textContent = '⚠ Lỗi F2: Quá áp'; btn.className = 'btn-red'; }
  if (vClient && vClient.connected) pubVirtual();
}

function resetVirtualEspState() {
  vMode = 'AUTO';
  vManFan = 50;
  vAutoFan = 45;
  vFault = 0;
  setSimDust(140);
  const btn = document.getElementById('btnSimFault');
  btn.textContent = '⚠ Giả lập lỗi: Tắt';
  btn.className = 'btn-amber';
}

function toggleVirtualEsp() {
  const btn = document.getElementById('btnSimEsp');
  if (vClient) {
    clearInterval(vTimer);
    vClient.publish(baseTopic() + '/lwt', 'offline', { retain: true });
    vClient.end(true);
    vClient = null;
    btn.textContent = '⚡ Bật ESP32 Ảo (MQTT)';
    btn.className = 'btn-green';
    return;
  }

  const b = baseTopic();
  vClient = mqtt.connect(document.getElementById('brokerUrl').value, {
    clientId: 'sim_esp32_' + Math.random().toString(16).slice(2, 8),
    will: { topic: b + '/lwt', payload: 'offline', qos: 0, retain: true }
  });

  vClient.on('connect', () => {
    vClient.publish(b + '/lwt', 'online', { retain: true });
    vClient.subscribe(b + '/cmd');
    btn.textContent = '■ Tắt ESP32 Ảo';
    btn.className = 'btn-red';
    vTimer = setInterval(pubVirtual, 1000);
    pubVirtual();
  });

  vClient.on('message', (topic, payload) => {
    try {
      const c = JSON.parse(payload.toString());
      if (c.mode) vMode = c.mode;
      if (c.fan !== undefined) {
        let f = Math.max(0, Math.min(100, parseInt(c.fan, 10)));
        if (f > 0 && f < 35) f = 35;
        vManFan = f;
        vMode = 'MAN';
      }
      pubVirtual();
    } catch (e) {}
  });
}

function pubVirtual() {
  if (!vClient || !vClient.connected) return;
  const dVal = vFault ? 0.0 : Math.max(0, vRawDust + (Math.random() - 0.5) * 6);
  if (!vFault) {
    if (vAutoFan === 0 && dVal > 50) vAutoFan = 45;
    else if (vAutoFan === 45) { if (dVal > 115) vAutoFan = 70; else if (dVal < 35) vAutoFan = 0; }
    else if (vAutoFan === 70) { if (dVal > 215) vAutoFan = 100; else if (dVal < 90) vAutoFan = 45; }
    else if (vAutoFan === 100 && dVal < 190) vAutoFan = 70;
  }
  const fan = vMode === 'MAN' ? vManFan : (vFault ? 45 : vAutoFan);
  const vo = vFault === 1 ? 0.0 : (vFault === 2 ? 5.0 : (0.90 + dVal / 200.0));
  vClient.publish(baseTopic() + '/status', JSON.stringify({
    dust: +dVal.toFixed(1), vo: +vo.toFixed(2), fan, mode: vMode, fault: vFault, kick: 0, rssi: -54
  }));
}
