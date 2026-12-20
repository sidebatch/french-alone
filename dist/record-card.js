import { drawRoom } from './room-art.js';
import { defaultLayout } from './room-core.js';
// Draw the preview and the downloaded file from the same local canvas.
// System fonts and the cached Lou sprite keep card export available offline.
export async function makeRecordCard(record) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const font = '"Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  function box(x, y, width, height, radius, fill) {
    ctx.beginPath(); ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius); ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function text(value, x, y, size, color = '#35533e', weight = 500) {
    ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`;
    ctx.textAlign = 'center'; ctx.fillText(value, x, y);
  }
  ctx.fillStyle = '#fcfaf4'; ctx.fillRect(0, 0, 1080, 1350);
  ctx.strokeStyle = '#c5d2b7'; ctx.lineWidth = 2; ctx.setLineDash([8, 10]);
  ctx.strokeRect(34, 34, 1012, 1282); ctx.setLineDash([]);
  text('F R E N C H   A L O N E', 540, 120, 32, '#66805b', 700);
  const [year, month, day] = record.date.split('-').map(Number);
  text(`${year}년 ${month}월 ${day}일`, 540, 222, 52, '#728268');

  box(60, 300, 960, 600, 54, '#edf2e3');
  ctx.save(); ctx.clip();
  await drawRoom(ctx, record.room || defaultLayout(), 60, 300, 960, 600);
  ctx.restore();
  box(362, 866, 356, 68, 34, record.stamp ? '#dce9ce' : '#eee8d7');
  text('오늘의 학습 완료', 540, 912, 33, '#526c41', 700);

  box(60, 960, 960, 162, 30, '#f4f2e8');
  const questions = record.partial && !record.questions ? '기록 있음' : `${record.questions}문제`;
  text(questions, 300, 1033, 53, '#35533e', 700);
  text(record.partial ? '기록된 문제' : '완료한 문제', 300, 1088, 27, '#718165');
  text(`+${record.xp.toLocaleString('ko-KR')} XP`, 780, 1033, 53, '#35533e', 700);
  text('경험치', 780, 1088, 27, '#718165');
  text(`${record.streak}일 연속 학습`, 540, 1190, 35);
  text(record.partial ? '이전 기초 학습은 문제 수가 남아 있지 않아요.' : 'Un petit pas, chaque jour.', 540, 1250, 27, '#7b8970');
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG export failed')), 'image/png'));
}
