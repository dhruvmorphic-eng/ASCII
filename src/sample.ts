export function makeSample() {
  const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 760;
  const c = canvas.getContext('2d')!; c.fillStyle = '#101113'; c.fillRect(0, 0, 1000, 760);
  let seed = 19; const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 220; i++) { const x = random() * 1000, y = random() * 760; c.fillStyle = `rgba(190,200,175,${random() * 0.42})`; c.fillRect(x, y, 2, 2); }
  c.save(); c.translate(500, 380); c.rotate(-0.34);
  const ring = (front: boolean) => {
    for (let i = 0; i < 48; i++) { const r = 255 + i * 2.3; c.beginPath(); c.ellipse(0, 0, r, r * 0.29, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); c.strokeStyle = i % 6 === 0 ? '#131819' : `rgba(${153 + i},${163 + i},${126 + i},${0.38 + random() * 0.55})`; c.lineWidth = 1.6; c.stroke(); }
  };
  ring(false);
  const gradient = c.createRadialGradient(-80, -100, 8, 40, 70, 290); gradient.addColorStop(0, '#e4e6bb'); gradient.addColorStop(0.35, '#b5c399'); gradient.addColorStop(0.65, '#6e8068'); gradient.addColorStop(1, '#111817');
  c.beginPath(); c.arc(0, 0, 191, 0, Math.PI * 2); c.fillStyle = gradient; c.fill();
  c.save(); c.clip();
  for (let y = -190; y < 190; y += 5) { c.strokeStyle = `rgba(30,43,30,${0.03 + random() * 0.15})`; c.lineWidth = 1 + random() * 4; c.beginPath(); c.ellipse(0, y, 203, 25, 0, 0, Math.PI * 2); c.stroke(); }
  c.restore(); ring(true); c.restore();
  return { canvas, width: 1000, height: 760, name: 'saturn-sample.png' };
}
