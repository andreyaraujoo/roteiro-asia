#!/usr/bin/env node
/* Publica um guia dos lugares no Realtime Database.

   node tools/guias/publicar.mjs <guia.json> [audio] [--viagem <id> --ponto <id>[,<id>]] [--aprovar] [--enviar]

   guia.json: { "id": "wat-pho", "nome": "...", "cidade": "...", "historia": ["..."], "curiosidades": ["..."] }
   audio: o arquivo baixado do NotebookLM. Vira AAC mono de 48 kbps (.m4a) e é gravado em pedaços de base64,
   porque o plano gratuito do Firebase não tem Cloud Storage.
   Sem --aprovar o guia fica como rascunho: só o administrador vê no site.
   Sem --enviar o script só monta o arquivo e mostra o comando; com --enviar ele grava pelo Firebase CLI (precisa de firebase login).
   Os textos e lotes ficam fora deste repositório, que é público. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PROJETO = 'roteiro-asia', PEDACO = 500000;
const args = process.argv.slice(2), opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : ''; }, flag = (k) => { const i = args.indexOf(k); if (i >= 0) args.splice(i, 1); return i >= 0; };
const viagem = opt('--viagem'), pontos = opt('--ponto').split(',').filter(Boolean), aprovar = flag('--aprovar'), enviar = flag('--enviar');
const [arqGuia, arqAudio] = args;
const sai = (m) => { console.error(m); process.exit(1); };
if (!arqGuia) sai('Uso: node tools/guias/publicar.mjs <guia.json> [audio] [--viagem <id> --ponto <id>] [--aprovar] [--enviar]');
if (pontos.length && !viagem) sai('Informe --viagem junto com --ponto.');

const g = JSON.parse(readFileSync(arqGuia, 'utf8'));
if (!/^[a-z0-9-]{2,60}$/.test(g.id || '')) sai('O id do guia precisa ter de 2 a 60 letras minúsculas, números ou hífens.');
const lista = (a) => (Array.isArray(a) ? a : []).map((x) => String(x).trim()).filter(Boolean);
const historia = lista(g.historia), curiosidades = lista(g.curiosidades);
if (!g.nome || !historia.length) sai('O guia precisa de nome e de pelo menos um parágrafo de história.');
if (curiosidades.length < 3 || curiosidades.length > 5) console.warn(`Aviso: ${curiosidades.length} curiosidades; a especificação pede de 3 a 5.`);
if (historia.length > 12 || curiosidades.length > 12 || [...historia, ...curiosidades].some((x) => x.length > 2000)) sai('Texto grande demais: o site mostra até 12 parágrafos de até 2.000 caracteres.');

const up = {}, guia = { nome: String(g.nome).slice(0, 120), cidade: String(g.cidade || '').slice(0, 120), historia, curiosidades, status: aprovar ? 'aprovado' : 'rascunho', t: Date.now(), dur: 0, partes: 0, mime: 'audio/mp4' };
const dir = mkdtempSync(join(tmpdir(), 'guia-'));
if (arqAudio) {
  const m4a = join(dir, g.id + '.m4a');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', arqAudio, '-vn', '-ac', '1', '-c:a', 'aac', '-b:a', '48k', '-movflags', '+faststart', m4a]);
  guia.dur = Math.round(parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', m4a]).toString()));
  guia.bytes = statSync(m4a).size;
  const b64 = readFileSync(m4a).toString('base64'), partes = {};
  for (let i = 0; i * PEDACO < b64.length; i++) partes[i] = b64.slice(i * PEDACO, (i + 1) * PEDACO);
  guia.partes = Object.keys(partes).length;
  up['guiasAudio/' + g.id] = partes;
}
up['guias/' + g.id] = guia;
pontos.forEach((p) => { if (!/^[A-Za-z0-9_-]{1,60}$/.test(p)) sai('Id de ponto inválido: ' + p); up[`trips/${viagem}/guias/${p}`] = g.id; });

const saida = join(dir, 'update.json');
writeFileSync(saida, JSON.stringify(up));
console.log(`${guia.nome}: ${guia.status}, ${historia.length} parágrafos, ${curiosidades.length} curiosidades` + (arqAudio ? `, áudio de ${guia.dur} s, ${(guia.bytes / 1048576).toFixed(2)} MB em ${guia.partes} pedaço(s)` : ', sem áudio') + (pontos.length ? `, ligado a ${pontos.length} ponto(s)` : ''));
const cmd = ['database:update', '/', saida, '--project', PROJETO, '--force'];
if (!enviar) { console.log('Nada foi gravado. Para gravar:\n  firebase ' + cmd.join(' ')); process.exit(0); }
execFileSync('firebase', cmd, { stdio: 'inherit' });
console.log('Gravado.');
