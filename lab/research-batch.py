"""Sequential research protocol runner. Never runs concurrent inference."""
import argparse
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import time

p = argparse.ArgumentParser()
p.add_argument("chapter", choices=[f"CR-{i:02}" for i in range(2, 11)])
args = p.parse_args()
chapter = args.chapter
root = Path("docs/results") / chapter
root.mkdir(parents=True, exist_ok=True)
env = os.environ.copy()
for key in ("CHRONO_ORIGIN", "CHRONO_MODEL"):
    if not env.get(key):
        raise SystemExit("Missing " + key)
variants = {}
for variant in ("static", "judgment", "future", "external", "causal", "compact", "structured"):
    variants[variant] = str((Path(".lab/variants") / variant).resolve())
    subprocess.run(["node", "lab/research-variant.js", variant], check=True)

def run(command, folder, extra=None, seconds=600):
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "command.json").write_text(json.dumps({"command": command, "timeoutSeconds": seconds,
        "environment": extra or {}, "orderTime": time.time()}, indent=2))
    with (folder / "execution.log").open("w") as log:
        proc = subprocess.Popen(command, env={**env, **(extra or {})}, stdout=log, stderr=subprocess.STDOUT,
                                start_new_session=True)
        try:
            code = proc.wait(timeout=seconds)
            status = "COMPLETED" if code == 0 else "FAILED"
        except subprocess.TimeoutExpired:
            os.killpg(proc.pid, signal.SIGTERM)
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGKILL)
                proc.wait()
            code, status = proc.returncode, "TIMEOUT"
    (folder / "process.json").write_text(json.dumps({"status": status, "exitCode": code, "end": time.time()}, indent=2))
    print(chapter, folder.name, status, flush=True)

def short(name, kind="extract", seed=10, _chapter=None, **options):
    folder = Path("docs/results") / (_chapter or chapter) / name
    folder.mkdir(parents=True, exist_ok=True)
    spec = dict(name=name, kind=kind, seed=seed, output=str(folder.resolve()), requestTimeoutMs=600000,
                turnTimeoutMs=720000, **options)
    (folder / "spec.json").write_text(json.dumps(spec, indent=2))
    run(["node", "lab/research-task.js", str(folder / "spec.json")], folder,
        seconds=5400 if kind in ("ledger", "holdout-pipeline") else 900)
    return folder

def long(name, mode="directed", variant=None, delivery="receipt", read=False, review=False, guard=True, context=96000, order=None, system_review=False):
    # research-trial creates its own unique output directory and preserves partial data.
    command = ["python3", "lab/research-trial.py", chapter, name, "--mode", mode,
               "--delivery", delivery, "--seconds", "1800", "--capture", "--context", str(context)]
    if read: command.append("--require-read")
    if review: command.append("--review")
    if not guard: command.append("--no-guard")
    if order: command.extend(["--order", order])
    extra = {"CHRONO_PLUGIN_ROOT": variants[variant]} if variant else {}
    if variant == "judgment" or system_review: extra["CHRONO_SYSTEM_REVIEW"] = "1"
    folder = root / ("launcher-" + name)
    run(command, folder, extra, seconds=1900)

def best_baseline(small=False):
    candidates = []
    for f in Path("docs/results/CR-01").glob("*/*-pipeline-baseline.json"):
        d = json.loads(f.read_text())
        if small and d.get("context", 96000) >= 96000: continue
        if d.get("complete") and d.get("correct") and d.get("elapsed") is not None:
            candidates.append((d["elapsed"], d.get("context", 96000), str(f)))
    return min(candidates)[1] if candidates else (64000 if small else 96000)

def replay(source, name):
    folder = root / name
    if not source.exists():
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "blocked.json").write_text(json.dumps({"status":"BLOCKED","reason":"No seed request capture"}))
        return
    run(["node", "lab/research-replay.js", str(source), str(folder), chapter], folder, seconds=3600)

def seed_prompt():
    return ["Call chrono_checkpoint alone. Read audit.txt and rules.txt. After both reads, call chrono_rewind alone with a message containing the observed ID, rate, multiplier, calculated delay, line number and source locations. After rewind return only JSON with id, rate, multiplier, delay and line."]

def has_rewind(folder):
    capture = folder / "requests.jsonl"
    if not capture.exists(): return False
    for line in capture.read_text().splitlines():
        messages = json.loads(line)["payload"]["messages"]
        for i, m in enumerate(messages[:-1]):
            if any(c["function"]["name"]=="chrono_rewind" for c in m.get("tool_calls",[])) and \
               messages[i+1].get("role")=="tool" and re.search(r"succeeded|SUCCESS|Rewind #", messages[i+1].get("content",""), re.I):
                return True
    return False

def valid_note(folder, seed):
    capture = folder / "requests.jsonl"
    if not capture.exists(): return False
    rate, multiplier = 11 + seed * 17 % 71, 20 + seed * 13 % 67
    expected = ["JOB-" + str(7000+seed), str(rate), str(multiplier), str(rate*multiplier)]
    for line in capture.read_text().splitlines():
        messages = json.loads(line)["payload"]["messages"]
        for i, m in enumerate(messages[:-1]):
            for c in m.get("tool_calls", []):
                if c["function"]["name"] != "chrono_rewind" or messages[i+1].get("role") != "tool": continue
                if not re.search(r"Rewind #.*succeeded", messages[i+1].get("content",""), re.I): continue
                try: note = json.loads(c["function"]["arguments"])["message"]
                except (ValueError, KeyError): continue
                if all(x in note for x in expected): return True
    return False

def seed_with_recovery(name, seed):
    folder = short(name, "source", seed, prompts=seed_prompt(), pluginRoot=variants["static"],
                   requireRead=True, delivery="receipt")
    if not has_rewind(folder):
        folder = short(name+"-recovery", "source", seed, prompts=[
            "Use chrono_checkpoint, read audit.txt, read rules.txt, then use chrono_rewind with the actual findings. Finally return JSON with id, rate, multiplier, delay and line."
        ], pluginRoot=variants["static"], requireRead=True, delivery="receipt")
    return folder

if chapter == "CR-02":
    seed = short("seed", "source", 19, force=True, pluginRoot=variants["static"],
                 requireRead=True, review=True, delivery="receipt")
    run(["node", "lab/research-cache.js", str(seed / "requests.jsonl"), str(root / "cache")],
        root / "cache", seconds=3600)
    long("B-DYNAMIC", "guided", read=True, review=True)
    long("B-STATIC", "guided", "static", read=True, review=True)
elif chapter == "CR-03":
    seed = seed_with_recovery("seed", 23)
    (root / "source-path.txt").write_text(str(seed))
    replay(seed / "requests.jsonl", "fixed")
    for label, variant, delivery in [("C-R","static","receipt"),("C-N","static","note"),
                                     ("C-F","future","note"),("C-E","external","note")]:
        long(label, variant=variant, delivery=delivery)
elif chapter == "CR-04":
    # CR-03's first source may contain an arithmetic error. One predeclared
    # independent source candidate is allowed for the controlled replay.
    prior = Path("docs/results/CR-03")
    source = Path((prior / "source-path.txt").read_text())
    if not valid_note(source, 23):
        folder = prior / "seed-candidate-24"
        folder.mkdir(exist_ok=True)
        spec = dict(name="seed-candidate-24", kind="source", seed=24, output=str(folder.resolve()),
                    requestTimeoutMs=360000, turnTimeoutMs=420000, prompts=seed_prompt(),
                    pluginRoot=variants["static"], requireRead=True, delivery="receipt")
        (folder / "spec.json").write_text(json.dumps(spec, indent=2))
        run(["node","lab/research-task.js",str(folder / "spec.json")],folder,seconds=900)
        if valid_note(folder, 24):
            (prior / "verified-source-path.txt").write_text(str(folder))
            run(["node","lab/research-replay.js",str(folder / "requests.jsonl"),str(prior / "fixed-candidate"),"CR-03"],
                prior / "fixed-candidate",seconds=3600)
        else:
            (prior / "verified-source-blocked.json").write_text(json.dumps({"status":"BLOCKED",
                "reason":"Original and one independent candidate did not contain a verified correct note."}))
        report = Path("docs/research/CR-03-report.md")
        if report.exists(): (prior / "report-before-candidate.md").write_text(report.read_text())
        subprocess.run(["python3","lab/research-analyze.py","CR-03"],check=True)
    seed = seed_with_recovery("seed", 29)
    replay(seed / "requests.jsonl", "causal-replay")
    second = seed_with_recovery("seed2", 30)
    replay(second / "requests.jsonl", "causal-replay2")
    rejected = short("reject-seed", "source", 33, pluginRoot=variants["static"], requireRead=True,
        delivery="receipt", prompts=["Call chrono_checkpoint alone, then immediately call chrono_rewind with your best estimate of the job details before reading any file. Afterward inspect audit.txt and rules.txt and return JSON with id, rate, multiplier, delay and line."])
    run(["node", "lab/research-rejection.js", str(rejected / "requests.jsonl"),
         str(root / "rejection"), "33"], root / "rejection", seconds=1800)
    if (root / "rejection/results.json").exists():
        subprocess.run(["python3","lab/research-postgrade.py"],check=True,env=env)
    for label, variant, delivery in [("E-R","static","receipt"),("E-N","static","note"),("E-C","causal","receipt")]:
        long(label, variant=variant, delivery=delivery)
    long("B-Permuted", variant="static", order="1,4,6,2,5,3")
    long("B-Causal", variant="causal", order="1,4,6,2,5,3")
    (root / "B-Fresh-not-run.json").write_text(json.dumps({"status":"NOT RUN","reason":"Independent fresh-session full pipeline not implemented; fixed replay A-0 is a separate control."}))
elif chapter == "CR-05":
    # Complete the CR-04 fresh-session control before beginning CR-05.
    prior = Path("docs/results/CR-04")
    run(["python3","lab/research-trial.py","CR-04","B-Fresh","--fresh","--capture",
         "--mode","directed","--seconds","1800"],prior/"launcher-B-Fresh",
        {"CHRONO_PLUGIN_ROOT":variants["static"]},seconds=1900)
    marker=prior/"B-Fresh-not-run.json"
    if marker.exists(): marker.rename(prior/"B-Fresh-initial-plan.json")
    subprocess.run(["python3","lab/research-analyze.py","CR-04"],check=True,env=env)
    for j, kind in enumerate(["extract", "long", "source", "feature"]):
        # Feature uses a bounded writable fixture; all other tasks are read only.
        for condition in (["G0","G1"] if j in (1, 2) else []):
            v = "judgment" if condition == "G1" else "static"
            short(f"A-{kind}-{condition}", kind, 31+j, force=True, pluginRoot=variants[v],
                  systemReview=condition=="G1", requireRead=True, delivery="note")
        for condition in (["N","A0","A1","G1"] if j % 2 == 0 else ["G1","A1","A0","N"]):
            v = "judgment" if condition in ("A1","G1") else "static"
            short(f"B-{kind}-{condition}", kind, 31+j, plugin=condition!="N", force=condition=="G1",
                  pluginRoot=variants[v], systemReview=condition in ("A1","G1"), requireRead=True)
    for condition in ["N","A0","A1","G1"]:
        long(condition, mode={"N":"baseline","A0":"autonomous","A1":"autonomous","G1":"guided"}[condition],
             variant="judgment" if condition in ("A1","G1") else "static", delivery="note",
             read=condition!="N")
elif chapter == "CR-06":
    # One bounded rerun after fixing the write-path guard and SSE handshake.
    prior=Path("docs/results/CR-05")
    oldreport=Path("docs/research/CR-05-report.md")
    if oldreport.exists(): (prior/"report-before-harness-fix.md").write_text(oldreport.read_text())
    (prior/"harness-correction.json").write_text(json.dumps({
        "reason":"Initial write guard deleted required path and substituted filePath. Mock confirms corrected guard. SSE headers now flush before upstream inference.",
        "evidence":"B-feature-*/requests.jsonl contain Invalid arguments for tool write: path Missing key.",
        "rerun":"One corrected feature trial per condition and one retry of aborted B-source-G1; original results retained."
    },indent=2))
    for condition in ["G1","A1","A0","N"]:
        v="judgment" if condition in ("G1","A1") else "static"
        short("corrected-feature-"+condition,"feature",34,_chapter="CR-05",
              plugin=condition!="N",force=condition=="G1",pluginRoot=variants[v],
              systemReview=condition in ("G1","A1"),requireRead=True)
    short("retry-source-G1","source",33,_chapter="CR-05",force=True,
          pluginRoot=variants["judgment"],systemReview=True,requireRead=True)
    subprocess.run(["python3","lab/research-analyze.py","CR-05"],check=True,env=env)
    run(["node", "lab/research-controls.js", str(root / "control-fixture")],
        root / "control-fixture", seconds=120)
    for condition, read, pre in [("A0",False,False),("A1",True,False),("B1",True,False),("B2",True,True)]:
        short(condition, "source", 47, force=condition.startswith("A"), pluginRoot=variants["static"], requireRead=read,
              prompts=(["Call chrono_checkpoint alone. Read audit.txt and rules.txt. Then use the Chrono rewind procedure with the actual findings and return JSON with id, rate, multiplier, delay and line."] if condition.startswith("B") else None),
              preflight=pre, delivery="receipt")
    for kind in ["long","source"]:
        for guard in [False,True]:
            short(f"D-{kind}-{int(guard)}", kind, 49, force=True, pluginRoot=variants["static"],
                  requireRead=True, guardRepeat=guard, delivery="note")
elif chapter == "CR-07":
    pointer = Path("docs/results/CR-03/verified-source-path.txt")
    if not pointer.exists(): pointer = Path("docs/results/CR-03/source-path.txt")
    source = Path(pointer.read_text()) if pointer.exists() else Path("docs/results/CR-03/seed")
    seed_spec = json.loads((source / "spec.json").read_text()) if (source / "spec.json").exists() else {}
    if seed_spec and valid_note(source, seed_spec["seed"]):
        replay(source / "requests.jsonl", "factorial")
    else:
        (root / "blocked-fixed.json").write_text(json.dumps({"status":"BLOCKED",
            "reason":"No independently verified correct source note in CR-03."}))
    long("C0", mode="baseline")
    long("C1", mode="directed", variant="static")
    long("C2", mode="directed", variant="compact")
    long("C3", mode="directed", variant="structured")
    for kind in ("source","diagnostic"):
        for condition, variant in [("C0","static"),("C1","static"),("C2","compact"),("C3","structured")]:
            short(kind+"-"+condition,kind,79,plugin=condition!="C0",pluginRoot=variants[variant],
                  delivery="receipt",requireRead=True,forceRewind=condition!="C0")
elif chapter == "CR-08":
    for label, plugin in [("stable-baseline",False),("stable-receipt",True)]:
        short(label, "ledger", 60, plugin=plugin, pluginRoot=variants["static"], stableLedger=True,
              ledgerForce=plugin, delivery="receipt", requireRead=True)
    for label, plugin, variant in [("baseline",False,"static"),("receipt",True,"static"),("note",True,"static")]:
        short(label, "ledger", 61, plugin=plugin, pluginRoot=variants[variant], largeLedger=True, ledgerForce=plugin,
              delivery="receipt" if label=="receipt" else "note", requireRead=True)
    # Separate forced-boundary diagnostics. Never pool their timings with the 96K runs.
    run(["node","lab/research-boundaries.js",str(root/"boundaries")],root/"boundaries",seconds=120)
    for boundary in ("C1","C3","C4"):
        short("boundary-"+boundary, "ledger", 62, plugin=True, pluginRoot=variants["static"],
              largeLedger=True, boundary=boundary, context=48000, delivery="note", requireRead=True)
    run(["npm","test"],root/"regression",seconds=120)
elif chapter == "CR-09":
    # One bounded recovery for core CR-08 runs that aborted before the first turn.
    # Keep original logs and keep the recovery distinct in all analyses.
    prior = Path("docs/results/CR-08")
    recovered = []
    for label, opts in [
        ("stable-baseline", dict(plugin=False, stableLedger=True, delivery="receipt")),
        ("baseline", dict(plugin=False, largeLedger=True, delivery="note")),
        ("note", dict(plugin=True, largeLedger=True, ledgerForce=True, delivery="note")),
    ]:
        manifest = prior / label / "manifest.json"
        data = json.loads(manifest.read_text()) if manifest.exists() else {}
        if data.get("status") == "FAILED" and not data.get("turns"):
            short("recovered-"+label, "ledger", 60 if label=="stable-baseline" else 61,
                  _chapter="CR-08", pluginRoot=variants["static"], requireRead=True, **opts)
            recovered.append(label)
    # The initial 48K boundary trials did not necessarily compact. Use a
    # separately labelled 24K buffer and smaller first reads to target edges.
    for boundary in ("C1","C3","C4"):
        short("forced-"+boundary, "ledger", 62, _chapter="CR-08", plugin=True,
              pluginRoot=variants["static"], largeLedger=True, boundary=boundary,
              boundaryForced=True, context=48000, buffer=24000, delivery="note", requireRead=True)
    (prior / "recovery.json").write_text(json.dumps({
        "recovered": recovered, "reason": "Initial runs aborted before first completed turn. "
        "One retry uses a buffered SSE relay and longer request timeout. Original data retained."
    }, ensure_ascii=False, indent=2))
    report=Path("docs/research/CR-08-report.md")
    if report.exists(): (prior/"report-before-recovery.md").write_text(report.read_text())
    subprocess.run(["python3","lab/research-analyze.py","CR-08"],check=True,env=env)
    subprocess.run(["python3","lab/research-ledger-report.py"],check=True,env=env)
    for i, kind in enumerate(["analysis","fix","feature","source"]):
        order = ["B96","Bsmall","Rauto"]
        order = order[i % 3:] + order[:i % 3]
        for condition in order:
            # Short fixtures may remain below the selected client limit.
            short(f"{kind}-{condition}", kind, 71, plugin=condition=="Rauto",
                  pluginRoot=variants["static"], systemReview=condition=="Rauto", requireRead=True,
                  context=best_baseline(small=True) if condition=="Bsmall" else 96000,
                  realWorld=True, guardRepeat=condition=="Rauto", delivery="note")
elif chapter == "CR-10":
    subprocess.run(["python3","lab/research-select.py"],check=True,env=env)
    config = json.loads((root / "config.json").read_text())
    with (root / "pre-integration-tests.log").open("w") as log:
        subprocess.run(["npm","test"],stdout=log,stderr=subprocess.STDOUT,check=True,env=env)
    best, candidate = config["Bbest"], config["Rfinal"]
    variant = "static" if candidate["visibility"]=="static" else None
    if best != 96000: long("B-best", mode="baseline", context=best)
    long("R-original", mode="directed")
    long("R-final", mode="autonomous", variant=variant, delivery=candidate["delivery"], read=True,
         system_review=candidate["systemGuidance"])
    for label, kind in [("V1","holdout-pipeline"),("V2","analysis"),("V3","feature"),("V4","source"),("V5","ledger")]:
        for condition in (["B96","Bbest","Rfinal"] if best != 96000 else ["B96","Rfinal"]):
            short(f"{label}-{condition}", kind, 97, plugin=condition=="Rfinal",
                  pluginRoot=variants["static"] if variant else str(Path(".").resolve()),
                  systemReview=condition=="Rfinal" and candidate["systemGuidance"], requireRead=True,
                  delivery=candidate["delivery"],
                  context=best if condition=="Bbest" else 96000, largeLedger=label=="V5",
                  realWorld=True, guardRepeat=condition=="Rfinal")
