#!/usr/bin/env python3
"""
Build PULSE's recorded coach voice with Kokoro (open-source TTS, Apache 2.0), voice "Heart".

One-time setup (about 350 MB, kept outside the repo):
  python3 -m venv ~/.local/share/pulse-kokoro/venv
  ~/.local/share/pulse-kokoro/venv/bin/pip install kokoro-onnx soundfile
  mkdir -p ~/.local/share/pulse-kokoro/models && cd ~/.local/share/pulse-kokoro/models
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

Run:
  ~/.local/share/pulse-kokoro/venv/bin/python tools/build-voice.py            # every missing clip
  ~/.local/share/pulse-kokoro/venv/bin/python tools/build-voice.py --limit 5  # try a few first

1. Lists every line the app can say (voice-lines.html, rendered by headless Chrome).
2. Speaks each missing line with Kokoro (2-3 s per clip on a Mac).
3. Trims leading/trailing silence, converts to small AAC (.m4a) clips with macOS afconvert,
   and writes audio/voice/index.json mapping each line's text to its clip.
Re-running only makes clips that are new or whose text changed, and removes unused ones.
"""
import argparse, array, hashlib, html, json, os, re, subprocess, sys, tempfile, time, wave

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'audio', 'voice')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
MODELS = os.path.expanduser('~/.local/share/pulse-kokoro/models')
SETTINGS = {'engine': 'kokoro-v1.0', 'voice': 'af_heart', 'speed': 1.05, 'lang': 'en-us'}


def lines():
    page = 'file://' + os.path.join(ROOT, 'voice-lines.html')
    dom = subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--allow-file-access-from-files', '--dump-dom', page],
                         capture_output=True, text=True, timeout=120).stdout
    m = re.search(r'<pre id="lines">(.*?)</pre>', dom, re.S)
    if not m:
        sys.exit('Could not read voice-lines.html')
    return json.loads(html.unescape(m.group(1)))


def spoken(text):
    """How a line should be read aloud (the text itself stays the lookup key)."""
    t = re.sub(r'\s*\+\s*', ' and ', text).replace('&', 'and')
    t = re.sub(r'(\d+)\s*[–-]\s*(\d+)', r'\1 to \2', t)
    return t


def clip_name(text):
    h = hashlib.sha1((json.dumps(SETTINGS, sort_keys=True) + '|' + text).encode()).hexdigest()[:12]
    return h + '.m4a'


def trim(src, dst, margin=0.05, thresh=500):
    """Cut silence before and after the speech, keeping a short margin."""
    with wave.open(src) as w:
        p = w.getparams(); frames = w.readframes(p.nframes)
    if p.sampwidth != 2:
        os.replace(src, dst); return
    a = array.array('h', frames)
    ch = p.nchannels
    loud = [i for i in range(0, len(a), ch * 64) if abs(a[i]) > thresh]
    if not loud:
        os.replace(src, dst); return
    m = int(margin * p.framerate) * ch
    a = a[max(0, loud[0] - m): min(len(a), loud[-1] + ch * 64 + m)]
    with wave.open(dst, 'wb') as w:
        w.setparams(p); w.writeframes(a.tobytes())


_tts = None
def speak(text, wav_path):
    global _tts
    if _tts is None:
        try:
            from kokoro_onnx import Kokoro
            import soundfile
        except ImportError:
            sys.exit('Kokoro is not installed: see the setup steps at the top of tools/build-voice.py')
        _tts = (Kokoro(os.path.join(MODELS, 'kokoro-v1.0.onnx'), os.path.join(MODELS, 'voices-v1.0.bin')), soundfile)
    k, sf = _tts
    audio, sr = k.create(spoken(text), voice=SETTINGS['voice'], speed=SETTINGS['speed'], lang=SETTINGS['lang'])
    sf.write(wav_path, audio, sr, subtype='PCM_16')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--limit', type=int, default=0)
    args = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, 'index.json')
    try:
        idx = json.load(open(idx_path))
    except Exception:
        idx = {}
    clips = {t: f for t, f in idx.get('clips', {}).items()}
    todo = [t for t in lines()]
    wanted = {t: clip_name(t) for t in todo}
    missing = [t for t in todo if not os.path.exists(os.path.join(OUT, wanted[t]))]
    if args.limit:
        missing = missing[:args.limit]
    print(f'{len(todo)} lines, {len(missing)} to generate', flush=True)

    def save():
        live = {t: wanted[t] for t in todo if os.path.exists(os.path.join(OUT, wanted[t]))}
        tmp = idx_path + '.tmp'
        json.dump({'settings': SETTINGS, 'count': len(live), 'clips': live}, open(tmp, 'w'), indent=0, ensure_ascii=False)
        os.replace(tmp, idx_path)

    t0 = time.time()
    with tempfile.TemporaryDirectory() as tmp:
        for n, text in enumerate(missing, 1):
            raw, cut, out = os.path.join(tmp, 'raw.wav'), os.path.join(tmp, 'cut.wav'), os.path.join(OUT, wanted[text])
            for attempt in range(3):
                try:
                    speak(text, raw); break
                except Exception as e:
                    print(f'  retry {attempt + 1} for {text!r}: {e}', flush=True); time.sleep(1)
            else:
                print(f'  SKIPPED {text!r}', flush=True); continue
            trim(raw, cut)
            subprocess.run(['afconvert', cut, out, '-f', 'm4af', '-d', 'aac', '-b', '48000', '-c', '1'], check=True)
            save()
            eta = (time.time() - t0) / n * (len(missing) - n)
            print(f'[{n}/{len(missing)}] {text[:60]!r}  ~{eta / 60:.0f} min left', flush=True)
    # drop clips no longer used by any line
    keep = set(wanted.values()) | {'index.json'}
    for f in os.listdir(OUT):
        if f not in keep and f.endswith('.m4a'):
            os.remove(os.path.join(OUT, f))
    save()
    print('done', flush=True)


if __name__ == '__main__':
    main()
