"""Teste do guia dos lugares com banco simulado.

Roda com: python3 tests/test_guia.py  (precisa de playwright e ffmpeg)
Serve a pasta do site, troca Leaflet e Firebase por stubs (tests/stubs), retira os atributos integrity
e bloqueia o resto da internet. Não testa as regras reais do Firebase nem o login de verdade.
"""
import base64, functools, http.server, json, os, re, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STUBS = os.path.join(ROOT, 'tests', 'stubs')
SHOTS = os.environ.get('GUIA_SHOTS', '')


def audio_b64(seconds):
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, 'a.m4a')
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'lavfi', '-i', f'sine=frequency=440:duration={seconds}', '-ac', '1', '-c:a', 'aac', '-b:a', '48k', out], check=True)
        return base64.b64encode(open(out, 'rb').read()).decode()


def chunks(s, n):
    return {str(i): s[i * n:(i + 1) * n] for i in range((len(s) + n - 1) // n)}


def trip():
    pl = lambda i, n, a: {'id': i, 'area': a, 'name': n, 'lat': 13.74, 'lon': 100.49, 'q': n, 'price': '', 'tours': '', 'tips': '', 'care': '', 'visit': 60}
    return {'origem': 'nova', 'v': 1, 'title': 'Viagem de teste', 'subtitle': '', 'facts': '', 'alerts': [], 'docs': [], 'checklist': [], 'flights': [], 'notes': [], 'stays': {},
            'places': [pl('p1', 'Grande Palácio', 'b1'), pl('p2', 'Almoço em Tha Tien', 'b1'), pl('p3', 'Wat Pho', 'b1'), pl('p4', 'Templo em rascunho', 'b1')],
            'stops': [{'id': 'b1', 'name': 'Bangkok', 'dates': '', 'nights': '', 'note': '', 'days': [{'title': 'Ter 09/02 · Os grandes templos', 'items': [{'t': '08:30', 'x': 'Grande Palácio'}, {'t': '11:30', 'x': 'Wat Pho'}], 'route': ['p1', 'p2', 'p3', 'p4']}]}]}


def db(a1, a2):
    S = trip()
    g = lambda nome, a, st='aprovado': {'nome': nome, 'cidade': 'Bangkok', 'historia': ['Primeiro parágrafo de ' + nome + '.', 'Segundo parágrafo.'], 'curiosidades': ['Curiosidade um.', 'Curiosidade dois.', 'Curiosidade três.'],
                                       'dur': 4, 'partes': len(a), 'mime': 'audio/mp4', 'status': st, 't': 1}
    return {'admin': 'outra-pessoa', 'pessoas': {'u1': {'name': 'Teste', 't': 1, 'trip': 'T1'}},
            'trips': {'T1': {'json': json.dumps(S, ensure_ascii=False), 't': 1, 'who': 'Teste', 'title': 'Viagem de teste', 'members': {'u1': {'role': 'editor', 'name': 'Teste', 'email': 'teste@example.com', 'code': 'x' * 16}},
                             'guias': {'p1': 'grande-palacio', 'p3': 'wat-pho', 'p4': 'rascunho'}}},
            'guias': {'grande-palacio': g('Grande Palácio', a1), 'wat-pho': g('Wat Pho', a2), 'rascunho': g('Templo em rascunho', a1, 'rascunho')},
            'guiasAudio': {'grande-palacio': a1, 'wat-pho': a2, 'rascunho': a1}}, S


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    a = audio_b64(4)
    a1, a2 = chunks(a, 4000), chunks(a, 7000)
    assert len(a1) > 1, 'o áudio de teste precisa vir em mais de um pedaço'
    data, S = db(a1, a2)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_address[1]}/'
    fails = []

    def check(cond, msg):
        print(('ok   ' if cond else 'FALHA ') + msg)
        if not cond:
            fails.append(msg)

    with sync_playwright() as p:
        b = p.chromium.launch()
        for width in (390, 360):
            ctx = b.new_context(viewport={'width': width, 'height': 800}, is_mobile=True, has_touch=True)
            ctx.add_init_script('window.__DB = %s; window.__USER = {uid: "u1", displayName: "Teste", email: "teste@example.com"}; window.__DENY = ["guias/rascunho", "guiasAudio/rascunho"];'
                                'localStorage.setItem("roteiro-asia-v1", %s); localStorage.setItem("roteiro-asia-v1-trip", "T1");' % (json.dumps(data), json.dumps(json.dumps(S))))

            def route(r):
                u = r.request.url
                if u.startswith(base):
                    if u.split('?')[0] in (base, base + 'index.html'):
                        html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
                        html = re.sub(r'\s(integrity|crossorigin)="[^"]*"', '', html)
                        return r.fulfill(body=html, content_type='text/html; charset=utf-8')
                    return r.continue_()
                if 'leaflet.js' in u:
                    return r.fulfill(path=os.path.join(STUBS, 'leaflet.js'), content_type='text/javascript')
                if 'firebase-app-compat' in u:
                    return r.fulfill(path=os.path.join(STUBS, 'firebase.js'), content_type='text/javascript')
                if u.endswith('.js'):
                    return r.fulfill(body='', content_type='text/javascript')
                return r.abort()
            ctx.route('**/*', route)
            pg = ctx.new_page()
            errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.goto(base)
            pg.get_by_role('button', name='Roteiro').click()
            pg.wait_for_selector('.gdia .gbtn')
            names = pg.locator('.gdia .gbtn').all_inner_texts()
            check(len(names) == 2 and 'Grande Palácio' in names[0] and 'Wat Pho' in names[1], f'[{width}px] Roteiro mostra os 2 guias aprovados, na ordem: {names}')
            check(not any('rascunho' in n.lower() for n in names), f'[{width}px] guia em rascunho, negado pela regra, não aparece')
            check(pg.locator('.gdia .gbtn', has_text='Almoço').count() == 0, f'[{width}px] ponto sem guia não ganha botão')
            if width == 390 and SHOTS:
                pg.screenshot(path=os.path.join(SHOTS, 'roteiro.png'))

            btn = pg.locator('.gdia .gbtn').first
            btn.click()
            sheet = pg.locator('#gsheet')
            check(sheet.is_visible(), f'[{width}px] modal abre')
            check(sheet.locator('#gtitle').inner_text() == 'Grande Palácio', f'[{width}px] modal mostra o nome do lugar')
            check(sheet.locator('.gbody p').count() >= 3 and sheet.locator('ul.gfacts li').count() == 3, f'[{width}px] modal mostra história e 3 curiosidades')
            check(pg.evaluate('document.activeElement && document.activeElement.id') == 'gclose', f'[{width}px] foco vai para o botão Fechar')
            play = sheet.locator('.gplay')
            pg.wait_for_function('!document.querySelector("#gsheet .gplay").disabled', timeout=5000)
            check(sheet.locator('.gmsg').is_hidden(), f'[{width}px] áudio montado a partir de {len(a1)} pedaços')
            if width == 390 and SHOTS:
                pg.screenshot(path=os.path.join(SHOTS, 'modal.png'))
            play.click()
            pg.wait_for_function('document.querySelector("#gsheet audio").currentTime > 0.8', timeout=5000)
            play.click()
            t1 = pg.evaluate('document.querySelector("#gsheet audio").currentTime')
            check(pg.evaluate('document.querySelector("#gsheet audio").paused'), f'[{width}px] pausa para o áudio')
            pg.wait_for_timeout(400)
            play.click()
            pg.wait_for_timeout(300)
            t2 = pg.evaluate('document.querySelector("#gsheet audio").currentTime')
            check(t2 >= t1, f'[{width}px] play de novo continua de onde parou ({t1:.2f}s → {t2:.2f}s)')
            check(pg.evaluate('+document.querySelector("#gsheet input[type=range]").value') >= 1, f'[{width}px] barra de progresso avança')
            sw = pg.evaluate('[document.documentElement.scrollWidth, document.querySelector("#gsheet").scrollWidth, innerWidth]')
            check(sw[0] <= sw[2] and sw[1] <= sw[2], f'[{width}px] sem rolagem horizontal {sw}')
            check(sheet.get_by_role('button', name='Sem guia anterior').is_disabled(), f'[{width}px] Anterior desativado no primeiro guia')
            sheet.get_by_role('button', name='Próximo guia: Wat Pho').click()
            check(pg.locator('#gsheet #gtitle').inner_text() == 'Wat Pho', f'[{width}px] Próximo abre o guia seguinte')
            check(pg.locator('#gsheet audio').count() == 1 and pg.evaluate('document.querySelectorAll("#gsheet").length') == 1, f'[{width}px] só um modal e um áudio por vez')
            check(pg.locator('#gsheet').get_by_role('button', name='Sem próximo guia').is_disabled(), f'[{width}px] Próximo desativado no último guia')
            pg.keyboard.press('Escape')
            check(pg.locator('#gsheet').count() == 0 and pg.locator('#gsheet audio').count() == 0, f'[{width}px] Esc fecha o modal e o áudio')
            check(pg.evaluate('document.activeElement && document.activeElement.dataset.g') == 'grande-palacio', f'[{width}px] foco volta ao botão de origem')

            pg.locator('.gdia .gbtn').first.click()
            pg.wait_for_function('!document.querySelector("#gsheet .gplay").disabled', timeout=5000)
            pg.locator('#gscrim').click(position={'x': 10, 'y': 10})
            check(pg.locator('#gsheet').count() == 0, f'[{width}px] tocar fora fecha o modal')

            pg.locator('.gdia .gbtn').nth(1).click()
            pg.wait_for_function('!document.querySelector("#gsheet .gplay").disabled', timeout=5000)
            pg.evaluate('(() => { const a = document.querySelector("#gsheet audio"); a.currentTime = 3.5; return a.play(); })()')
            pg.wait_for_function('document.querySelector("#gsheet audio").ended', timeout=6000)
            pg.locator('#gclose').click()
            check('ouvido' in pg.locator('.gdia .gbtn').nth(1).inner_text(), f'[{width}px] guia ouvido até o fim fica marcado como ouvido')
            check('ouvido' not in pg.locator('.gdia .gbtn').first.inner_text(), f'[{width}px] guia não terminado não fica marcado')

            pg.get_by_role('button', name='Mapa').click()
            pg.get_by_role('button', name='Rota do dia').click()
            check(pg.locator('ol.legs .gbtn').count() == 2, f'[{width}px] Rota do dia mostra o botão nos 2 pontos com guia')
            pg.get_by_role('button', name='Pontos').click()
            pg.locator('button.trow', has_text='Wat Pho').click()
            check(pg.locator('.card .gbtn').count() == 1, f'[{width}px] ficha do ponto mostra o botão do guia')
            pg.locator('.card .gbtn').click()
            check(pg.locator('#gsheet #gtitle').inner_text() == 'Wat Pho', f'[{width}px] botão da ficha abre o guia certo')
            pg.locator('#gclose').click()
            check(not errs, f'[{width}px] sem erros de JavaScript {errs[:2]}')
            ctx.close()
        b.close()
    srv.shutdown()
    print('\n' + ('Tudo certo.' if not fails else f'{len(fails)} falha(s).'))
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
