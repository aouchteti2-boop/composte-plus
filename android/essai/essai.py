"""Essai de l'application sur un émulateur : parcours d'un producteur et captures d'écran (voir .github/workflows/android.yml)."""
import json, os, re, subprocess, sys, time, unicodedata, urllib.request
import xml.etree.ElementTree as ET

OUT = 'captures'; os.makedirs(OUT, exist_ok=True)
API = 'http://localhost:4000/api'; PKG = 'tn.composteplus.app.debug'

def adb(*a, raw=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=60); return r.stdout if raw else r.stdout.decode('utf8', 'replace')
def nodes():
    for _ in range(6):
        adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml'); x = adb('shell', 'cat', '/sdcard/ui.xml')
        try: return list(ET.fromstring(x[x.index('<'):]).iter('node'))
        except (ET.ParseError, ValueError): time.sleep(1)
    raise SystemExit('Interface illisible')
def norm(s): return unicodedata.normalize('NFKC', s or '')
def find(text, exact=False, last=False):
    m = [n for n in nodes() if any((norm(n.get(k)) == text) if exact else (text in norm(n.get(k))) for k in ('text', 'content-desc'))]
    return (m[-1] if last else m[0]) if m else None
def centre(n):
    a, b, c, d = map(int, re.findall(r'\d+', n.get('bounds'))); return (a + c) // 2, (b + d) // 2
def tap(text, exact=False, scroll=True, last=False, tries=10):
    for i in range(tries):
        n = find(text, exact, last)
        if n is not None:
            x, y = centre(n); adb('shell', 'input', 'tap', str(x), str(y)); time.sleep(1.3); return
        if scroll and i >= 2: swipe(i < 7)
        time.sleep(1)
    shot('echec'); print([norm(n.get('text')) for n in nodes() if n.get('text')]); sys.exit(f'Introuvable : {text}')
def swipe(up=True): adb('shell', 'input', 'swipe', '540', '1500' if up else '900', '540', '700' if up else '1500', '700'); time.sleep(.9)
def wait(text, seconds=30):
    for _ in range(seconds):
        if find(text) is not None: return
        time.sleep(1)
    shot('echec'); print([norm(n.get('text')) for n in nodes() if n.get('text')]); sys.exit(f'Absent : {text}')
def type_(text): adb('shell', f"input text '{text}'"); time.sleep(.8)
def email(text):
    # L'émulateur perd parfois des caractères : on relit le champ et on ressaisit si besoin.
    tap('Adresse e-mail')
    for _ in range(4):
        type_(text)
        if find(text, exact=True) is not None: return hide()
        adb('shell', 'input', 'keyevent', 'KEYCODE_MOVE_END'); adb('shell', 'input', 'keyevent', *['67'] * 60)
    sys.exit('Saisie impossible')
def back(): adb('shell', 'input', 'keyevent', '4'); time.sleep(1.2)
def hide():
    if 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'): back()
def shot(n): time.sleep(.9); open(f'{OUT}/{n}.png', 'wb').write(adb('exec-out', 'screencap', '-p', raw=True)); print('capture', n, flush=True)
def api(path, token=None, body=None):
    r = urllib.request.Request(API + path, data=json.dumps(body).encode() if body else None, headers={'Content-Type': 'application/json', **({'Authorization': f'Bearer {token}'} if token else {})}); return json.load(urllib.request.urlopen(r))

token = api('/auth/login', body={'email': 'citoyen@demo.composteplus.test', 'password': 'Demo2026!'})['token']
before = api('/declarations', token)['total']
adb('shell', 'am', 'start', '-W', '-n', 'tn.composteplus.app.debug/tn.composteplus.app.MainActivity')
wait('Se connecter', 60); shot('01-connexion')
email('citoyen@demo.composteplus.test'); tap('Mot de passe', exact=True); type_('Demo2026!'); hide(); tap('Se connecter', exact=True)
wait('Continuer'); shot('02a-kompi-badge'); tap('Continuer', exact=True); wait('Bonjour Amira'); shot('02-accueil'); swipe(); swipe(); shot('03-accueil-suite'); swipe(False)
tap('Déclarer', exact=True); wait('Que voulez-vous composter'); tap('Marc de café et thé'); shot('04-declaration')
for _ in range(2): swipe()
tap('5 kg', exact=True); shot('05-declaration-suite'); tap('Enregistrer la déclaration'); wait('Déclaration enregistrée'); shot('05b-kompi-declaration'); tap('Continuer', exact=True); wait('Demander la collecte'); shot('06-detail-declaration')
after = api('/declarations', token); assert after['total'] == before + 1 and after['items'][0]['estimated_kg'] == 5, after['items'][0]
tap('Demander la collecte'); wait('Déclarations à collecter'); shot('07-demande'); tap('Demander la collecte de'); wait('Demande envoyée'); tap('Continuer', exact=True); wait('À désigner'); shot('08-suivi-collecte')
c = api('/collections', token)['items'][0]; assert c['status'] == 'EN_ATTENTE' and c['estimated_kg'] == 5, c
back(); back(); tap('Collectes', exact=True, scroll=False, last=True); shot('09-collectes'); tap('Déchets', exact=True, scroll=False, last=True); shot('10-declarations')
tap('Apprendre', exact=True, scroll=False, last=True); wait('déchet organique'); shot('11-apprendre'); tap('Ce que vous pouvez composter'); wait('Matières'); shot('12-article'); back()
tap('Profil', exact=True, scroll=False, last=True); shot('13-profil')
# Notifications : une fois l'accord donné, le premier passage en arrière-plan doit afficher les messages non lus.
adb('shell', 'pm', 'grant', PKG, 'android.permission.POST_NOTIFICATIONS'); tap('Me prévenir', exact=True, last=True)
for _ in range(25):
    if PKG in adb('shell', 'dumpsys', 'notification', '--noredact').split('Snoozed')[0].split('NotificationRecord(', 1)[-1] and 'NotificationRecord(' in adb('shell', 'dumpsys', 'notification', '--noredact'): break
    time.sleep(2)
else: shot('echec'); sys.exit('Aucune notification Android')
print('Notification Android affichée'); adb('shell', 'cmd', 'statusbar', 'expand-notifications'); time.sleep(2); shot('18-notification-android'); adb('shell', 'cmd', 'statusbar', 'collapse'); time.sleep(1.5)
tap('Classement des quartiers'); wait('Depuis le début'); tap('Depuis le début', exact=True); wait('Ariana ville'); shot('19-classement'); back()
tap('Voir ma contribution'); wait('Historique'); shot('14-contribution'); back()
tap('Notifications'); wait('Collecte'); shot('15-notifications'); back()
tap('Se déconnecter'); tap('Se déconnecter', last=True); wait('Créer un compte'); tap('Créer un compte'); shot('16-inscription'); back()
email('agriculteur@demo.composteplus.test'); tap('Mot de passe', exact=True); type_('Demo2026!'); hide(); tap('Se connecter', exact=True); wait('Compost disponible'); shot('17-beneficiaire')
assert 'FATAL EXCEPTION' not in adb('logcat', '-d', '-b', 'crash'), 'Plantage détecté'
print('Essai Android réussi')
