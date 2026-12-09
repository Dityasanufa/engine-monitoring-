// === STATE SIMULASI ENGINE MONITORING ===
const state = {
  targetRpm: 550,
  currentRpm: 550,
  loadPct: 65,
  coolingPct: 100,
  ambientTemp: 32,
  tempJw: 78.5,       // Jacket Water Temp (°C)
  tempExh: 345.0,     // Exhaust Gas Temp (°C)
  pressLo: 4.25,      // Lube Oil Pressure (bar)
  pressFuel: 6.80,    // Fuel Oil Pressure (bar)
  pressScav: 1.85,    // Scavenge Air Pressure (bar)
  powerKw: 1430,
  running: true,
  elapsedSec: 0
};

// Riwayat data grafik real-time (maksimal 80 titik)
const historyTemp = [];
const historyPress = [];
const maxPoints = 80;

// === ELEMEN DOM ===
const rpmInput = document.getElementById("rpmInput");
const loadInput = document.getElementById("loadInput");
const coolingInput = document.getElementById("coolingInput");
const ambientInput = document.getElementById("ambientInput");
const loadSlider = document.getElementById("loadSlider");
const loadSliderVal = document.getElementById("loadSliderVal");

const toggleSimBtn = document.getElementById("toggleSimBtn");
const faultBtn = document.getElementById("faultBtn");
const resetBtn = document.getElementById("resetBtn");
const resetCamBtn = document.getElementById("resetCamBtn");
const liveClock = document.getElementById("liveClock");

const statusCard = document.getElementById("statusCard");
const statusText = document.getElementById("statusText");
const valTempJw = document.getElementById("valTempJw");
const valTempExh = document.getElementById("valTempExh");
const valPressLo = document.getElementById("valPressLo");
const valPressFuel = document.getElementById("valPressFuel");
const valPower = document.getElementById("valPower");

const hudRpm = document.getElementById("hudRpm");
const hudTemp = document.getElementById("hudTemp");
const hudPress = document.getElementById("hudPress");

const trendCanvas = document.getElementById("trendCanvas");
const trendCtx = trendCanvas.getContext("2d");

// === INISIALISASI THREE.JS (3D MARINE ENGINE MODEL) ===
const threeContainer = document.getElementById("threeContainer");
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  45,
  threeContainer.clientWidth / threeContainer.clientHeight,
  0.1,
  1000
);
camera.position.set(8.5, 6.2, 9.5);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(threeContainer.clientWidth, threeContainer.clientHeight);
renderer.setPixelRatio(window.devicePixelRatio);
threeContainer.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;

// Pencahayaan Ruang Mesin
scene.add(new THREE.AmbientLight(0xffffff, 0.65));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
dirLight.position.set(10, 14, 8);
scene.add(dirLight);

const pointLight = new THREE.PointLight(0x38bdf8, 0.8, 25);
pointLight.position.set(-4, 5, 4);
scene.add(pointLight);

// Lantai Engine Room
const gridHelper = new THREE.GridHelper(24, 24, 0x38bdf8, 0x334155);
scene.add(gridHelper);

// Grup Mesin Diesel 6-Silinder 3D
const engineGroup = new THREE.Group();
scene.add(engineGroup);

// Bedplate / Crankcase Bawah
const bedplate = new THREE.Mesh(
  new THREE.BoxGeometry(6.4, 1.1, 2.4),
  new THREE.MeshPhongMaterial({ color: 0x334155 })
);
bedplate.position.set(0, 0.55, 0);
engineGroup.add(bedplate);

// Blok Silinder Utama (berubah warna kemerahan saat suhu tinggi)
const blockMat = new THREE.MeshPhongMaterial({
  color: 0x0284c7,
  emissive: 0x000000,
  shininess: 60
});
const cylinderBlock = new THREE.Mesh(
  new THREE.BoxGeometry(5.8, 1.5, 2.0),
  blockMat
);
cylinderBlock.position.set(0, 1.85, 0);
engineGroup.add(cylinderBlock);

// 6 Kepala Silinder (Cylinder Heads) & Pipa Exhaust Manifold
const headMat = new THREE.MeshPhongMaterial({ color: 0x94a3b8 });
const pistons = [];

for (let i = 0; i < 6; i++) {
  const xPos = -2.25 + i * 0.9;

  // Cylinder head cover
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.55, 1.45), headMat);
  head.position.set(xPos, 2.88, 0);
  engineGroup.add(head);

  // Indikator gerakan piston/valve di atas kepala silinder
  const valveIndicator = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.35, 16),
    new THREE.MeshPhongMaterial({ color: 0x38bdf8 })
  );
  valveIndicator.position.set(xPos, 3.25, 0);
  engineGroup.add(valveIndicator);
  pistons.push({ mesh: valveIndicator, phase: (i * Math.PI) / 3 });
}

// Exhaust Manifold (Pipa Gas Buang di sisi samping atas)
const exhaustMat = new THREE.MeshPhongMaterial({
  color: 0x475569,
  emissive: 0x000000
});
const exhaustPipe = new THREE.Mesh(
  new THREE.CylinderGeometry(0.32, 0.32, 6.0, 20),
  exhaustMat
);
exhaustPipe.rotation.z = Math.PI / 2;
exhaustPipe.position.set(0.2, 2.65, -1.25);
engineGroup.add(exhaustPipe);

// Turbocharger
const turboMesh = new THREE.Mesh(
  new THREE.CylinderGeometry(0.65, 0.65, 0.8, 24),
  new THREE.MeshPhongMaterial({ color: 0xeab308 })
);
turboMesh.rotation.x = Math.PI / 2;
turboMesh.position.set(3.2, 2.55, -1.1);
engineGroup.add(turboMesh);

// Flywheel (Roda Gila) yang berputar sesuai RPM mesin
const flywheelGroup = new THREE.Group();
flywheelGroup.position.set(-3.45, 1.15, 0);
engineGroup.add(flywheelGroup);

const flywheelRim = new THREE.Mesh(
  new THREE.CylinderGeometry(1.15, 1.15, 0.32, 32),
  new THREE.MeshPhongMaterial({ color: 0x64748b })
);
flywheelRim.rotation.z = Math.PI / 2;
flywheelGroup.add(flywheelRim);

const spokeMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.36, 2.1, 0.22),
  new THREE.MeshPhongMaterial({ color: 0xf8fafc })
);
flywheelGroup.add(spokeMesh);

// === RENDER RUMUS KATEX ===
function renderFormulas() {
  if (!window.katex) return;

  katex.render(
    "T_{\\text{jw}} = T_{\\text{amb}} + \\frac{\\Delta T_{\\text{beban}}}{\\eta_{\\text{pendingin}}}",
    document.getElementById("formulaTemp"),
    { throwOnError: false }
  );
  katex.render(
    "T_{\\text{exh}} = 140 + 2{,}8\\cdot\\text{Beban}(\\%) + 0{,}06\\cdot N",
    document.getElementById("formulaExh"),
    { throwOnError: false }
  );
  katex.render(
    "P_{\\text{lo}} = 1{,}4 + 3{,}4\\left(\\frac{N}{N_{\\text{maks}}}\\right) - \\Delta P_{\\text{suhu}}",
    document.getElementById("formulaPressLo"),
    { throwOnError: false }
  );
  katex.render(
    "P_{\\text{scav}} \\propto \\text{Beban} \\times N,\\quad P_{\\text{fuel}} \\approx 5{,}2\\text{--}8{,}5\\text{ bar}",
    document.getElementById("formulaPressFuel"),
    { throwOnError: false }
  );
  katex.render(
    "P_{\\text{out}} = P_{\\text{rated}} \\times \\left(\\frac{\\text{Beban}}{100}\\right)",
    document.getElementById("formulaPower"),
    { throwOnError: false }
  );
}

// === UPDATE SIMULASI DATA REAL-TIME ===
function stepTelemetry(dt) {
  if (!state.running) return;

  state.elapsedSec += dt;

  // Pembacaan input pengguna
  state.targetRpm = Math.max(0, Math.min(1000, parseFloat(rpmInput.value) || 0));
  state.loadPct = Math.max(0, Math.min(120, parseFloat(loadInput.value) || 0));
  state.coolingPct = Math.max(10, Math.min(100, parseFloat(coolingInput.value) || 100));
  state.ambientTemp = Math.max(10, Math.min(60, parseFloat(ambientInput.value) || 32));

  // Transisi RPM bertahap menuju target
  state.currentRpm += (state.targetRpm - state.currentRpm) * 0.12;

  const rpmRatio = state.currentRpm / 750;
  const loadRatio = state.loadPct / 100;
  const coolFactor = state.coolingPct / 100;
  const noise = (Math.random() - 0.5) * 0.4;

  // 1. Target Suhu Jacket Water (°C)
  const targetTempJw =
    state.currentRpm < 10
      ? state.ambientTemp + 2
      : state.ambientTemp + (28 * loadRatio + 18 * rpmRatio) / Math.max(0.25, coolFactor);
  state.tempJw += (targetTempJw - state.tempJw) * 0.08 + noise * 0.15;

  // 2. Target Suhu Gas Buang (°C)
  const targetTempExh =
    state.currentRpm < 10
      ? state.ambientTemp + 5
      : state.ambientTemp + 115 + 265 * loadRatio + 45 * rpmRatio;
  state.tempExh += (targetTempExh - state.tempExh) * 0.1 + noise * 0.8;

  // 3. Tekanan Minyak Lumas (bar) — turun sedikit jika oli terlalu panas (viskositas turun)
  const overheatDrop = state.tempJw > 85 ? (state.tempJw - 85) * 0.045 : 0;
  const targetPressLo =
    state.currentRpm < 10
      ? 0.0
      : Math.max(0.8, 1.6 + 3.5 * Math.min(1.2, rpmRatio) - overheatDrop);
  state.pressLo += (targetPressLo - state.pressLo) * 0.15 + noise * 0.03;

  // 4. Tekanan Bahan Bakar & Scavenge Air (bar)
  state.pressFuel = state.currentRpm < 10 ? 0.0 : 5.2 + 2.4 * loadRatio + noise * 0.04;
  state.pressScav = state.currentRpm < 10 ? 0.0 : 0.4 + 2.1 * loadRatio * rpmRatio + noise * 0.02;

  // 5. Daya Output Mesin (kW) — rated 2200 kW
  state.powerKw = state.currentRpm < 10 ? 0 : Math.round(2200 * loadRatio * Math.min(1.15, rpmRatio / 0.73));

  // Simpan riwayat untuk grafik bawah
  historyTemp.push(state.tempJw);
  historyPress.push(state.pressLo * 10); // dikali 10 agar sebanding skala sumbu Y grafik
  if (historyTemp.length > maxPoints) {
    historyTemp.shift();
    historyPress.shift();
  }

  updateUI();
}

// === PERBARUI PANEL KIRI, HUD, & WARNA 3D ===
function updateUI() {
  valTempJw.textContent = `${state.tempJw.toFixed(1)} °C (Batas: < 88 °C)`;
  valTempExh.textContent = `${state.tempExh.toFixed(1)} °C (Batas: < 420 °C)`;
  valPressFuel.textContent = `P_fuel = ${state.pressFuel.toFixed(2)} bar | P_scav = ${state.pressScav.toFixed(2)} bar`;
  valPower.textContent = `${state.powerKw.toLocaleString("id-ID")} kW`;

  hudRpm.textContent = Math.round(state.currentRpm);
  hudTemp.textContent = state.tempJw.toFixed(1);
  hudPress.textContent = state.pressLo.toFixed(2);

  // Badge Tekanan Lube Oil
  valPressLo.classList.remove("badge-green", "badge-yellow", "badge-red");
  if (state.currentRpm < 10) {
    valPressLo.classList.add("badge-yellow");
    valPressLo.textContent = `P_lo = 0.00 bar (Mesin Mati)`;
  } else if (state.pressLo < 2.2) {
    valPressLo.classList.add("badge-red");
    valPressLo.textContent = `P_lo = ${state.pressLo.toFixed(2)} bar (LOW PRESS ALARM)`;
  } else if (state.pressLo < 3.0) {
    valPressLo.classList.add("badge-yellow");
    valPressLo.textContent = `P_lo = ${state.pressLo.toFixed(2)} bar (Tekanan Rendah)`;
  } else {
    valPressLo.classList.add("badge-green");
    valPressLo.textContent = `P_lo = ${state.pressLo.toFixed(2)} bar (Normal)`;
  }

  // Kartu Status Utama Mesin
  statusCard.classList.remove("status-normal", "status-warning", "status-alarm", "status-stop");
  if (state.currentRpm < 10) {
    statusCard.classList.add("status-stop");
    statusText.textContent = "ENGINE STOP";
  } else if (state.tempJw >= 92 || state.tempExh >= 440 || state.pressLo < 2.2) {
    statusCard.classList.add("status-alarm");
    statusText.textContent = "ALARM / OVERHEAT";
  } else if (state.tempJw >= 84 || state.tempExh >= 400 || state.loadPct > 95) {
    statusCard.classList.add("status-warning");
    statusText.textContent = "WARNING (SUHU/BEBAN)";
  } else {
    statusCard.classList.add("status-normal");
    statusText.textContent = "NORMAL";
  }

  // Efek visual warna panas pada blok mesin & pipa exhaust 3D
  const heatRatio = Math.max(0, Math.min(1, (state.tempJw - 65) / 35));
  blockMat.emissive.setRGB(heatRatio * 0.65, heatRatio * 0.1, 0);

  const exhHeatRatio = Math.max(0, Math.min(1, (state.tempExh - 250) / 220));
  exhaustMat.emissive.setRGB(exhHeatRatio * 0.85, exhHeatRatio * 0.2, 0);

  // Update waktu simulasi
  const mins = String(Math.floor(state.elapsedSec / 60)).padStart(2, "0");
  const secs = String(Math.floor(state.elapsedSec % 60)).padStart(2, "0");
  liveClock.textContent = state.running
    ? `SIMULASI AKTIF • 00:${mins}:${secs}`
    : `SIMULASI DIJEDA • 00:${mins}:${secs}`;
}

// === GAMBAR GRAFIK REAL-TIME (CANVAS BAWAH) ===
function drawTrendChart() {
  const rect = trendCanvas.parentElement.getBoundingClientRect();
  trendCanvas.width = rect.width;
  trendCanvas.height = rect.height;

  const w = trendCanvas.width;
  const h = trendCanvas.height;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 42;
  const padBottom = 26;
  const plotW = w - padLeft - padRight;
  const plotH = h - padTop - padBottom;

  trendCtx.clearRect(0, 0, w, h);

  // Grid Horizontal & Skala Y (0 - 120)
  trendCtx.strokeStyle = "#e2e8f0";
  trendCtx.fillStyle = "#64748b";
  trendCtx.font = "11px Segoe UI, sans-serif";
  trendCtx.lineWidth = 1;

  for (let val = 0; val <= 120; val += 30) {
    const y = padTop + plotH - (val / 120) * plotH;
    trendCtx.beginPath();
    trendCtx.moveTo(padLeft, y);
    trendCtx.lineTo(w - padRight, y);
    trendCtx.stroke();
    trendCtx.fillText(`${val}`, 16, y + 4);
  }

  // Garis batas alarm suhu 90°C (putus-putus merah muda)
  const alarmY = padTop + plotH - (90 / 120) * plotH;
  trendCtx.strokeStyle = "#fca5a5";
  trendCtx.setLineDash([5, 5]);
  trendCtx.beginPath();
  trendCtx.moveTo(padLeft, alarmY);
  trendCtx.lineTo(w - padRight, alarmY);
  trendCtx.stroke();
  trendCtx.setLineDash([]);
  trendCtx.fillStyle = "#dc2626";
  trendCtx.fillText("Batas Suhu 90°C", w - padRight - 95, alarmY - 5);

  if (historyTemp.length < 2) return;

  const drawLine = (dataArr, color) => {
    trendCtx.strokeStyle = color;
    trendCtx.lineWidth = 2.5;
    trendCtx.beginPath();
    dataArr.forEach((v, idx) => {
      const clamped = Math.max(0, Math.min(120, v));
      const x = padLeft + (idx / (maxPoints - 1)) * plotW;
      const y = padTop + plotH - (clamped / 120) * plotH;
      if (idx === 0) trendCtx.moveTo(x, y);
      else trendCtx.lineTo(x, y);
    });
    trendCtx.stroke();
  };

  // Garis Merah = Suhu Jacket Water (°C), Garis Biru = Tekanan Oli (x10 bar)
  drawLine(historyTemp, "#dc2626");
  drawLine(historyPress, "#0284c7");
}

// === LOOP ANIMASI 3D & GRAFIK ===
let pistonTimer = 0;
function animate() {
  requestAnimationFrame(animate);

  if (state.running && state.currentRpm > 1) {
    const spinSpeed = (state.currentRpm / 600) * 0.25;
    flywheelGroup.rotation.x += spinSpeed;
    pistonTimer += spinSpeed * 2;

    // Gerakan naik-turun indikator 6 silinder & getaran halus mesin
    pistons.forEach((p) => {
      p.mesh.position.y = 3.22 + Math.sin(pistonTimer + p.phase) * 0.08;
    });

    const vib = Math.min(0.03, (state.currentRpm / 1000) * 0.02);
    engineGroup.position.y = Math.sin(pistonTimer * 3) * vib;
  }

  drawTrendChart();
  controls.update();
  renderer.render(scene, camera);
}
animate();

// Interval sampling telemetri setiap 250 ms
setInterval(() => stepTelemetry(0.25), 250);

// === EVENT LISTENERS ===
loadSlider.addEventListener("input", () => {
  loadInput.value = loadSlider.value;
  loadSliderVal.textContent = `${loadSlider.value}%`;
});

loadInput.addEventListener("input", () => {
  loadSlider.value = Math.min(110, Math.max(0, parseFloat(loadInput.value) || 0));
  loadSliderVal.textContent = `${loadInput.value}%`;
});

toggleSimBtn.addEventListener("click", () => {
  state.running = !state.running;
  toggleSimBtn.textContent = state.running ? "⏸ Jeda Simulasi" : "▶ Lanjut Simulasi";
  updateUI();
});

// Simulasi gangguan sistem pendingin (memicu kenaikan suhu menuju overheat)
faultBtn.addEventListener("click", () => {
  coolingInput.value = 25;
  loadInput.value = 95;
  loadSlider.value = 95;
  loadSliderVal.textContent = "95%";
});

resetBtn.addEventListener("click", () => {
  rpmInput.value = 550;
  loadInput.value = 65;
  coolingInput.value = 100;
  ambientInput.value = 32;
  loadSlider.value = 65;
  loadSliderVal.textContent = "65%";
  state.tempJw = 78.5;
  state.tempExh = 345.0;
  state.pressLo = 4.25;
  state.running = true;
  toggleSimBtn.textContent = "⏸ Jeda Simulasi";
  historyTemp.length = 0;
  historyPress.length = 0;
  updateUI();
});

resetCamBtn.addEventListener("click", () => {
  camera.position.set(8.5, 6.2, 9.5);
  controls.target.set(0, 1.5, 0);
  controls.update();
});

window.addEventListener("resize", () => {
  camera.aspect = threeContainer.clientWidth / threeContainer.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(threeContainer.clientWidth, threeContainer.clientHeight);
  drawTrendChart();
});

window.addEventListener("load", () => {
  // Isi beberapa data awal grafik
  for (let i = 0; i < 20; i++) {
    historyTemp.push(78.5);
    historyPress.push(42.5);
  }
  renderFormulas();
  updateUI();
});