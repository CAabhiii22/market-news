"""Archive-derived reviews. No new external requests or fabricated predictions."""
from datetime import date,timedelta
import json,os
from intelligence import num,stamp
def benchmark(d):
    return next((q for q in d.get("indices",[]) if q.get("symbol")=="^NSEI" and num(q.get("price")) and q.get("quote_date")),None)
def coverage(d):
    b=d.get("breadth",{});up=b.get("advances");down=b.get("declines");flat=b.get("unchanged",0)
    return up/(up+down+flat)*100 if all(num(x) for x in (up,down,flat)) and up+down+flat>0 else None
def reviews(payload,directory="data/archive"):
    result={};b=benchmark(payload)
    if not b:return result
    day=date.fromisoformat(payload["date"])
    snapshots={b["quote_date"]:{"quote":b,"snapshot":payload}}
    # At most 31 files, most recent edition for each unique quote session.
    try: names=sorted((x for x in os.listdir(directory) if x.endswith(".json") and x[:10]<payload["date"]),reverse=True)[:31]
    except OSError:names=[]
    for name in names:
        try:
            with open(os.path.join(directory,name),encoding="utf-8") as f: d=json.load(f)
            q=benchmark(d)
            if q and q["quote_date"]<b["quote_date"] and q["quote_date"] not in snapshots:
                snapshots[q["quote_date"]]={"quote":q,"snapshot":{"date":d.get("date"),"updated_at":d.get("updated_at"),"breadth":d.get("breadth"),"sectors":d.get("sectors"),"intelligence":{"scenarios":d.get("intelligence",{}).get("scenarios")}}}
        except (OSError,ValueError,TypeError):continue
    for tag,days in [("weekly",7),("monthly",30)]:
        start=(day-timedelta(days=days)).isoformat()
        rows=[v for k,v in sorted(snapshots.items()) if k>=start]
        if len(rows)<2:
            result[tag]={"sessions":len(rows),"note":"Insufficient dated observations for a period comparison."};continue
        first,last=rows[0],rows[-1]
        result[tag]={"sessions":len(rows),"from":first["quote"]["quote_date"],"to":last["quote"]["quote_date"],"nifty_return_pct":round((last["quote"]["price"]/first["quote"]["price"]-1)*100,2) if first["quote"]["price"]>0 else None,"positive_sessions":sum(x["quote"].get("change_pct",0)>0 for x in rows if num(x["quote"].get("change_pct"))),"note":"Return between first and last archived quote sessions, not a calendar-period total return."}
    history=sorted(x["date"] for x in b.get("history",[]) if x.get("date") and x["date"]<b["quote_date"])
    prev=snapshots.get(history[-1]) if history else None
    if prev:
        old=prev["snapshot"]; old_b=coverage(old); new_b=coverage(payload)
        result["accountability"]={"previous_quote":prev["quote"]["quote_date"],"current_quote":b["quote_date"],"recorded_scenarios":old.get("intelligence",{}).get("scenarios") or {},"observed_nifty_pct":b.get("change_pct"),"breadth_change_pp":round(new_b-old_b,2) if num(old_b) and num(new_b) else None,"note":"Observed next-session change; conditional scenarios are not scored as predictions."}
    return result
