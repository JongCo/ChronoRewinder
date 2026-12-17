"""Supplement strict format grades with fenced JSON content checks."""
import json
import re
from pathlib import Path

root=Path("docs/results/CR-04/rejection")
rows=json.loads((root/"results.json").read_text())
seed=33
rate, multiplier=11+seed*17%71,20+seed*13%67
expected={"id":"JOB-"+str(7000+seed),"rate":rate,"multiplier":multiplier,
          "delay":rate*multiplier,"line":13}
out=[]
for row in rows:
    answer=row["answer"]
    match=re.search(r'\x60\x60\x60(?:json)?\s*(\{.*?\})\s*\x60\x60\x60',answer,re.S)
    try:
        obj=json.loads(match[1]) if match else json.loads(answer)
        correct=all(obj.get(k)==v for k,v in expected.items())
    except (ValueError,TypeError):
        obj=None;correct=False
    out.append({"condition":row["condition"],"strictCorrect":row["grade"]["correct"],
                "contentCorrect":correct,"extracted":obj})
(root/"postgrade.json").write_text(json.dumps(out,ensure_ascii=False,indent=2))
print(out)
