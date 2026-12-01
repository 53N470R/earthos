const cities = [
  ['Bengaluru', 'India', 12.97, 77.59, 29, 23],
  ['Delhi', 'India', 28.61, 77.21, 35, 14],
  ['Singapore', 'Singapore', 1.35, 103.82, 31, 32],
  ['Tokyo', 'Japan', 35.68, 139.69, 28, 21],
  ['Nairobi', 'Kenya', -1.29, 36.82, 25, 27],
  ['London', 'UK', 51.51, -0.13, 22, 22],
  ['New York', 'USA', 40.71, -74.01, 27, 24],
  ['São Paulo', 'Brazil', -23.55, -46.63, 27, 26],
  ['Sydney', 'Australia', -33.87, 151.21, 26, 30]
];
const layers = {
  temperature: { title:'Temperature', label:'Afternoon temperature', unit:' °C', range:[20,42], colors:['#71d8ff','#ef8760'], note:'Modeled warm-season afternoon' },
  exposure: { title:'Heat exposure', label:'Heat exposure index', unit:' / 100', range:[0,100], colors:['#f1cd86','#fa6278'], note:'Demo index based on heat and canopy' },
  canopy: { title:'Tree canopy', label:'Tree canopy coverage', unit:'%', range:[0,50], colors:['#c5e5a1','#31e789'], note:'Illustrative share of city land shaded by trees' }
};
const scenarioNotes = {
  baseline:'Reference conditions with a gradual model warming trend.',
  heatwave:'Adds 4 °C to every city for the selected year.',
  cooling:'Adds 10 points of canopy and offsets 1.5 °C of heatwave warming.'
};
const $ = id => document.getElementById(id);
const rad = Math.PI / 180;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const canvas = $('globe');
const ctx = canvas.getContext('2d');
let cityIndex = 0;
let layer = 'temperature';
let year = 2025;
let scenario = 'baseline';
let lon = 72, lat = 16, zoom = 1;
let timer, frame, pointer;
let markers = [];
const coordinate = (angle, positive, negative) => Math.abs(angle).toFixed(2) + '° ' + (angle < 0 ? negative : positive);
const formatValue = (value, key) => (key === 'temperature' ? value.toFixed(1) : Math.round(value)) + layers[key].unit;
function model(city) {
  const increase = { baseline:0, heatwave:4, cooling:2.5 }[scenario];
  const temperature = city[4] + (year - 2000) * 0.035 + increase;
  const canopy = city[5] + (scenario === 'cooling' ? 10 : 0);
  const exposure = clamp((temperature - 23) * 6 + Math.max(0, 35 - canopy) * 0.2, 0, 100);
  return { temperature, canopy, exposure };
}
cities.forEach(([name, country], index) => $('city').add(new Option(name + ' · ' + country, index)));
Object.entries(layers).forEach(([key, config]) => {
  const button = document.createElement('button');
  button.className = 'layer';
  button.dataset.layer = key;
  const dot = document.createElement('span');
  dot.className = 'swatch';
  dot.style.background = config.colors[1];
  button.append(dot, config.title);
  button.onclick = () => { layer = key; update(); };
  $('layers').append(button);
});
const land = [];
for (let i = 0; i < LAND_MASK.length; i++) {
  if (LAND_MASK[i] === '1') land.push([-179 + (i % 180) * 2, -89 + Math.floor(i / 180) * 2]);
}
const grid = [];
for (let meridian = -180; meridian < 180; meridian += 30) {
  grid.push(Array.from({length:91}, (_, i) => [meridian, -90 + i * 2]));
}
for (let parallel = -60; parallel <= 60; parallel += 30) {
  grid.push(Array.from({length:181}, (_, i) => [-180 + i * 2, parallel]));
}
const vector = ([longitude, latitude]) => {
  const a = longitude * rad, b = latitude * rad;
  return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
};
const landVectors = land.map(vector);
const gridVectors = grid.map(line => line.map(vector));
const cityVectors = cities.map(city => vector([city[3], city[2]]));
function colorFor(value) {
  const config = layers[layer];
  const fraction = clamp((value - config.range[0]) / (config.range[1] - config.range[0]), 0, 1);
  const rgb = config.colors.map(hex => hex.slice(1).match(/../g).map(pair => parseInt(pair, 16)));
  return rgb[0].map((component, i) => Math.round(component + (rgb[1][i] - component) * fraction)).join(',');
}
function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const x = w / 2, y = h / 2 + 2;
  const radius = Math.min(w * 0.37, h * 0.404) * zoom;
  const cosLon = Math.cos(lon * rad), sinLon = Math.sin(lon * rad);
  const cosLat = Math.cos(lat * rad), sinLat = Math.sin(lat * rad);
  function project([vx, vy, vz]) {
    const tangent = vz * cosLon + vx * sinLon;
    return [x + radius * (vx * cosLon - vz * sinLon),
      y - radius * (vy * cosLat - tangent * sinLat),
      vy * sinLat + tangent * cosLat];
  }
  const backdrop = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w,h) * .65);
  backdrop.addColorStop(0, '#16382c');
  backdrop.addColorStop(1, '#071410');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0,0,w,h);
  ctx.fillStyle = '#a3edc34a';
  for (let i = 1; i <= 104; i++) {
    const sx = ((i * 137.507) % 103) / 103 * w;
    const sy = ((i * 53.79) % 101) / 101 * h;
    ctx.fillRect(sx, sy, i % 9 === 0 ? 2 : 1, 1);
  }
  ctx.strokeStyle = '#79f7ad22';
  ctx.lineWidth = 1;
  for (const ring of [1.08,1.19]) {
    ctx.beginPath(); ctx.arc(x,y,radius * ring,0,2*Math.PI); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(x,y,radius,0,2*Math.PI);
  const sea = ctx.createRadialGradient(x-radius*.4,y-radius*.46,0,x,y,radius);
  sea.addColorStop(0,'#205448'); sea.addColorStop(.8,'#102d2a'); sea.addColorStop(1,'#123d35');
  ctx.fillStyle = sea;
  ctx.shadowColor = '#5dead278';
  ctx.shadowBlur = 27;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#62d8aa99'; ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = '#9debc831';
  ctx.beginPath();
  for (const line of gridVectors) {
    let visible = false;
    for (const point of line) {
      const [px, py, depth] = project(point);
      if (depth >= 0) {
        if (visible) ctx.lineTo(px,py); else ctx.moveTo(px,py);
      }
      visible = depth >= 0;
    }
  }
  ctx.stroke();
  for (const point of landVectors) {
    const [px, py, depth] = project(point);
    if (depth <= 0) continue;
    const size = Math.max(.8, radius * .0155 * (.55 + depth * .45));
    ctx.fillStyle = 'rgba(126,224,170,' + (.15 + depth * .54).toFixed(2) + ')';
    ctx.fillRect(px-size/2,py-size/2,size,size);
  }
  markers = [];
  const indices = cities.map((_, i) => i).filter(i => i !== cityIndex);
  indices.push(cityIndex);
  for (const index of indices) {
    const [px, py, depth] = project(cityVectors[index]);
    if (depth < .06 || px < 0 || px > w || py < 0 || py > h) continue;
    const value = model(cities[index])[layer];
    const config = layers[layer];
    const fraction = clamp((value-config.range[0]) / (config.range[1]-config.range[0]),0,1);
    const tone = colorFor(value);
    const selected = index === cityIndex;
    const haloSize = 12 + fraction * 16 + (selected ? 6 : 0);
    const halo = ctx.createRadialGradient(px,py,1,px,py,haloSize);
    halo.addColorStop(0,'rgba('+tone+',.82)');
    halo.addColorStop(1,'rgba('+tone+',0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(px,py,haloSize,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = selected ? '#ffffff' : 'rgb('+tone+')';
    ctx.beginPath(); ctx.arc(px,py,selected ? 4 : 2.8,0,Math.PI*2); ctx.fill();
    markers.push({index,x:px,y:py});
  }
  ctx.restore();
  const selectedMarker = markers.find(marker => marker.index === cityIndex);
  if (selectedMarker) {
    const label = cities[cityIndex][0];
    ctx.font = '600 13px Segoe UI, sans-serif';
    const width = ctx.measureText(label).width + 18;
    const px = clamp(selectedMarker.x + 10, 4, w - width - 4);
    const py = clamp(selectedMarker.y - 32, 53, h - 62);
    ctx.fillStyle = '#0d201af0';
    ctx.strokeStyle = '#649983';
    ctx.beginPath(); ctx.roundRect(px,py,width,25,6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e9f8ef'; ctx.fillText(label,px+9,py+17);
  }
}
function scheduleDraw() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(draw);
}
function update() {
  const city = cities[cityIndex];
  const config = layers[layer];
  $('city').value = cityIndex;
  $('coordinates').textContent = coordinate(city[2],'N','S') + ' · ' + coordinate(city[3],'E','W');
  $('metric-label').textContent = config.label;
  $('metric').textContent = formatValue(model(city)[layer], layer);
  $('metric-note').textContent = config.note;
  $('scenario-note').textContent = scenarioNotes[scenario];
  $('map-context').textContent = config.title + ' · ' + year;
  $('year').value = year;
  $('year-label').textContent = year;
  const gradient = document.createElement('span');
  gradient.className = 'gradient';
  gradient.style.background = 'linear-gradient(90deg,' + config.colors.join(',') + ')';
  $('legend').replaceChildren(formatValue(config.range[0],layer),gradient,formatValue(config.range[1],layer));
  document.querySelectorAll('.layer').forEach(button => button.setAttribute('aria-pressed', button.dataset.layer === layer));
  scheduleDraw();
}
function selectCity(index) {
  cityIndex = index;
  lon = cities[index][3];
  lat = clamp(cities[index][2], -80, 80);
  zoom = 1.27;
  update();
}
function adjustZoom(amount) {
  zoom = clamp(zoom + amount, .72, 2.65);
  scheduleDraw();
}
function stopPlayback() {
  clearInterval(timer); timer = undefined;
  $('play').textContent = '▶';
  $('play').setAttribute('aria-label','Play timeline');
}
$('city').onchange = event => selectCity(Number(event.target.value));
$('scenario').onchange = event => { scenario = event.target.value; update(); };
$('year').oninput = event => { stopPlayback(); year = Number(event.target.value); update(); };
$('play').onclick = () => {
  if (timer) { stopPlayback(); return; }
  if (year === 2050) { year = 2000; update(); }
  $('play').textContent = '❚❚';
  $('play').setAttribute('aria-label','Pause timeline');
  timer = setInterval(() => {
    year += 1; update();
    if (year >= 2050) stopPlayback();
  }, 280);
};
$('reset').onclick = () => { lon = 72; lat = 16; zoom = 1; scheduleDraw(); };
$('zoom-in').onclick = () => adjustZoom(.22);
$('zoom-out').onclick = () => adjustZoom(-.22);
$('about').onclick = () => $('details').showModal();
canvas.addEventListener('pointerdown', event => {
  if (pointer || event.button !== 0) return;
  pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,moved:false};
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return;
  if (!pointer.moved && Math.hypot(event.clientX-pointer.startX,event.clientY-pointer.startY) < 4) return;
  pointer.moved = true;
  lon -= (event.clientX-pointer.x) * .45 / zoom;
  lat = clamp(lat + (event.clientY-pointer.y) * .45 / zoom, -85, 85);
  pointer.x = event.clientX; pointer.y = event.clientY;
  scheduleDraw();
});
canvas.addEventListener('pointerup', event => {
  if (pointer?.id !== event.pointerId) return;
  if (!pointer.moved) {
    const rect = canvas.getBoundingClientRect();
    const target = markers.map(marker => ({...marker,distance:Math.hypot(marker.x-event.clientX+rect.left,marker.y-event.clientY+rect.top)}))
      .filter(marker => marker.distance < 15).sort((a,b) => a.distance-b.distance)[0];
    if (target) selectCity(target.index);
  }
  pointer = undefined;
});
canvas.addEventListener('lostpointercapture', () => { pointer = undefined; });
canvas.addEventListener('keydown', event => {
  switch (event.key) {
    case 'ArrowLeft': lon -= 8; break;
    case 'ArrowRight': lon += 8; break;
    case 'ArrowUp': lat = clamp(lat+8,-85,85); break;
    case 'ArrowDown': lat = clamp(lat-8,-85,85); break;
    case '+': case '=': adjustZoom(.22); break;
    case '-': adjustZoom(-.22); break;
    default: return;
  }
  event.preventDefault();
  scheduleDraw();
});
new ResizeObserver(scheduleDraw).observe(canvas);
update();
