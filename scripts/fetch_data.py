"""Descarrega o histórico real dos futuros (NQ, ES, GC, BZ) para o Simulador Pro.

Corre no GitHub Actions a cada hora. Grava data/<SIMBOLO>_<TF>.json, que a app
lê quando abre, para o gráfico começar no histórico real e só depois simular.
"""
import json, math, os, time
import yfinance as yf

SYMS = {"NQ": "NQ=F", "ES": "ES=F", "GC": "GC=F", "BZ": "BZ=F"}
# tf da app: (intervalo do Yahoo, período pedido, velas a guardar)
PLAN = {
    "1m": ("1m", "7d", 7000),  # a app usa as últimas 1500; o ficheiro junta até MERGE_1M velas
    "15m": ("15m", "60d", 800),
    "1h": ("60m", "730d", 1800),
    "1D": ("1d", "10y", 1400),
    "1W": ("1wk", "15y", 600),
}

MERGE_1M = 14000  # ~2 semanas de velas de 1 minuto para o modo Mercado real
os.makedirs("data", exist_ok=True)
meta = {"updated": int(time.time()), "files": {}}
for s, y in SYMS.items():
    for tf, (iv, per, keep) in PLAN.items():
        try:
            df = yf.download(y, interval=iv, period=per, progress=False,
                             auto_adjust=False, threads=False)
            if df is None or df.empty:
                raise RuntimeError("sem dados")
            if hasattr(df.columns, "levels"):
                df.columns = df.columns.get_level_values(0)
            df = df.dropna(subset=["Open", "High", "Low", "Close"]).tail(keep)
            rows = []
            for ts, r in df.iterrows():
                v = r.get("Volume", 0)
                v = 0 if v is None or (isinstance(v, float) and math.isnan(v)) else int(v)
                o, h, l, c = (round(float(r[k]), 4) for k in ("Open", "High", "Low", "Close"))
                rows.append([int(ts.timestamp()), o, max(h, o, c), min(l, o, c), c, v])
            if len(rows) < 20:
                raise RuntimeError(f"poucas velas ({len(rows)})")
            if tf == "1m":  # junta às velas que já tínhamos, para guardar mais dias
                try:
                    with open(f"data/{s}_{tf}.json") as f:
                        old = json.load(f).get("d", [])
                    byt = {r[0]: r for r in old}
                    byt.update({r[0]: r for r in rows})
                    rows = [byt[t] for t in sorted(byt)][-MERGE_1M:]
                except (OSError, ValueError):
                    pass
            with open(f"data/{s}_{tf}.json", "w") as f:
                json.dump({"s": s, "y": y, "tf": tf, "u": int(time.time()), "d": rows},
                          f, separators=(",", ":"))
            meta["files"][f"{s}_{tf}"] = {"n": len(rows), "last": rows[-1][0]}
            print(f"{s} {tf}: {len(rows)} velas, última {rows[-1][0]}")
        except Exception as e:  # um símbolo falhado não pára os outros
            print(f"ERRO {s} {tf}: {e}")
        time.sleep(1)

with open("data/meta.json", "w") as f:
    json.dump(meta, f, separators=(",", ":"))
