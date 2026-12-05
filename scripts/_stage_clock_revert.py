import subprocess, tempfile, os

def head(path):
    return subprocess.check_output(['git', 'show', 'HEAD:' + path]).decode('utf-8')

edits = {
    'js/hub-visuals.js': [
        ('              <circle cx="50" cy="50" r="47" fill="none" stroke="var(--border-color)" stroke-width="1.6"/>\n'
         '              <circle cx="50" cy="50" r="44" fill="none" stroke="var(--border-subtle)" stroke-width="0.6"/>',
         '              <circle cx="50" cy="50" r="47" fill="none" stroke="var(--border-color)" stroke-width="0.8"/>\n'
         '              <circle cx="50" cy="50" r="44" fill="none" stroke="var(--border-subtle)" stroke-width="0.3"/>'),
    ],
    'index.html': [
        ('hub-visuals.js?v=108', 'hub-visuals.js?v=109'),
    ],
    'service-worker.js': [
        ('haven-schedule-v115', 'haven-schedule-v116'),
    ],
}

tmp = tempfile.NamedTemporaryFile(delete=False)
try:
    for path, reps in edits.items():
        data = head(path)
        for old, new in reps:
            count = data.count(old)
            assert count == 1, (path, old[:50], count)
            data = data.replace(old, new)
        tmp.seek(0)
        tmp.truncate()
        tmp.write(data.encode('utf-8'))
        tmp.flush()
        blob = subprocess.check_output(['git', 'hash-object', '-w', tmp.name]).decode().strip()
        subprocess.check_call(['git', 'update-index', '--cacheinfo', '100644,' + blob + ',' + path])
        print(path, 'staged')
finally:
    tmp.close()
    os.unlink(tmp.name)
