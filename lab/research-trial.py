"""Run one isolated research trial, retaining partial results on timeout."""
import argparse
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import time

parser = argparse.ArgumentParser()
parser.add_argument("chapter")
parser.add_argument("name")
parser.add_argument("--context", type=int, default=96000)
parser.add_argument("--mode", default="baseline")
parser.add_argument("--seconds", type=int, default=1800)
parser.add_argument("--delivery", choices=["receipt", "note"], default="receipt")
parser.add_argument("--guard", action=argparse.BooleanOptionalAction, default=True)
parser.add_argument("--require-read", action="store_true")
parser.add_argument("--review", action="store_true")
parser.add_argument("--capture", action="store_true")
parser.add_argument("--order", default="1,2,3,4,5,6")
parser.add_argument("--fresh", action="store_true")
args = parser.parse_args()
run_id = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()) + "-" + args.name
folder = Path("docs/results") / args.chapter / run_id
folder.mkdir(parents=True, exist_ok=False)
env = dict(os.environ, CHRONO_TRIAL=run_id, CHRONO_CONTEXT=str(args.context), CHRONO_BUFFER="16000")
env["CHRONO_ORDER"] = args.order
if args.fresh: env["CHRONO_FRESH"] = "1"
command = ["node", "lab/live.js", "--pipeline", "--xhigh"]
if args.delivery == "receipt":
    command.append("--receipt")
if args.guard:
    command.append("--guard")
if args.require_read:
    command.append("--require-read")
if args.review:
    command.append("--review")
command.append(args.mode)
if args.capture:
    env["CHRONO_CAPTURE"] = str((folder / "requests.jsonl").resolve())
manifest = {
    "id": run_id, "chapter": args.chapter, "context": args.context, "buffer": 16000,
    "command": command, "order": args.order, "fresh": args.fresh, "secondsLimit": args.seconds, "startUnix": time.time(),
}
def save_manifest():
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2))
save_manifest()
with (folder / "execution.log").open("w") as log:
    process = subprocess.Popen(command, env=env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
    try:
        code = process.wait(timeout=args.seconds)
        manifest["status"] = "COMPLETED" if code == 0 else "FAILED"
    except subprocess.TimeoutExpired:
        manifest["status"] = "TIMEOUT"
        os.killpg(process.pid, signal.SIGTERM)
        try:
            process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
        code = process.returncode
manifest.update(endUnix=time.time(), exitCode=code)
for path in Path(".lab/results").glob(run_id + "-xhigh-pipeline-*"):
    shutil.copy2(path, folder / path.name)
save_manifest()
if args.capture:
    subprocess.run(["python3", "lab/research-events.py", str(folder)], check=False)
print(json.dumps(manifest), flush=True)
