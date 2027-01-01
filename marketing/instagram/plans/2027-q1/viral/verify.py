"""Run every quiz snippet and write answers.json: {lang:idx -> output}. Needs python3, node, and a scratch PostgreSQL on PGHOST/PGPORT."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))
from quizzes import JS, PY, SQL  # noqa: E402

PYWRAP = "import sys\ntry:\n    exec(compile(sys.argv[1], 'q', 'exec'), {})\nexcept Exception as e:\n    print(type(e).__name__)\n"


def run_py(code):
    return subprocess.run([sys.executable, "-I", "-c", PYWRAP, code], capture_output=True, text=True, timeout=10).stdout


def run_js(code):
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as f:
        f.write("try {\n" + code + "\n} catch (e) { console.log(e.constructor.name) }\n")
    r = subprocess.run(["node", f.name], capture_output=True, text=True, timeout=10)
    os.unlink(f.name)
    return r.stdout


def run_sql(code):
    r = subprocess.run(["psql", "-X", "-At", "-P", "null=NULL", "-F", " | ", "-U", "postgres", "-v", "ON_ERROR_STOP=1",
                        "-c", "SET DateStyle = 'ISO, MDY'", "-c", code], capture_output=True, text=True, timeout=10,
                       env={**os.environ, "PGHOST": os.environ.get("PGHOST", "/var/tmp/qpg"), "PGPORT": os.environ.get("PGPORT", "55432")})
    if r.returncode:
        msg = r.stderr.strip().splitlines()[0]
        return "ERROR: " + msg.split("ERROR:", 1)[-1].strip()
    out = [x for x in r.stdout.splitlines() if x not in ("SET", "CREATE TABLE")]
    out = [{"t": "true", "f": "false"}.get(x, x) for x in out]
    return "\n".join(out) if out else "(no rows)"


def norm(s):
    lines = [x.rstrip() for x in s.strip().splitlines()]
    return " ".join(lines) if len(lines) > 1 and all(len(x) <= 4 for x in lines) else "\n".join(lines)


ans = {}
for lang, bank, fn in (("py", PY, run_py), ("js", JS, run_js), ("sql", SQL, run_sql)):
    for i, (code, _) in enumerate(bank):
        ans[f"{lang}:{i}"] = norm(fn(code))
(HERE / "answers.json").write_text(json.dumps(ans, indent=1, ensure_ascii=False) + "\n")
for k, v in ans.items():
    print(k, repr(v))
