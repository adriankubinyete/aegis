#!/usr/bin/env python3
"""Generates observability/grafana/dashboards/aegis.json. Run: python3 observability/build-dashboard.py"""
import json, os
ds = {"type": "prometheus", "uid": "prometheus"}
panels = []

def ts(title, exprs, x, y, w=12, h=8, unit="short"):
    panels.append({"type": "timeseries", "title": title, "datasource": ds, "gridPos": {"x": x, "y": y, "w": w, "h": h},
        "fieldConfig": {"defaults": {"unit": unit}, "overrides": []},
        "targets": [{"datasource": ds, "expr": e, "legendFormat": l, "refId": chr(65 + i)} for i, (e, l) in enumerate(exprs)]})

def stat(title, expr, x, y, w=6, h=4, unit="short", mappings=None):
    d = {"unit": unit}
    if mappings:
        d["mappings"] = mappings
        d["thresholds"] = {"mode": "absolute", "steps": [{"color": "red", "value": None}, {"color": "green", "value": 1}]}
    panels.append({"type": "stat", "title": title, "datasource": ds, "gridPos": {"x": x, "y": y, "w": w, "h": h},
        "fieldConfig": {"defaults": d, "overrides": []}, "targets": [{"datasource": ds, "expr": expr, "refId": "A"}],
        "options": {"colorMode": "background" if mappings else "value"}})

ready = [{"type": "value", "options": {"1": {"text": "READY"}, "0": {"text": "NOT READY"}}}]
stat("Readiness (min of checks)", "min(aegis_readiness)", 0, 0, mappings=ready)
stat("Requests/s", "sum(rate(http_requests_total[5m]))", 6, 0, unit="reqps")
stat("5xx error rate", 'sum(rate(http_requests_total{status_class="5xx"}[5m])) / sum(rate(http_requests_total[5m]))', 12, 0, unit="percentunit")
stat("4xx error rate", 'sum(rate(http_requests_total{status_class="4xx"}[5m])) / sum(rate(http_requests_total[5m]))', 18, 0, unit="percentunit")
q = lambda p: f"histogram_quantile({p}, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))"
ts("Latency p50 per route", [(q(0.5), "{{route}}")], 0, 4, 8, unit="s")
ts("Latency p95 per route", [(q(0.95), "{{route}}")], 8, 4, 8, unit="s")
ts("Latency p99 per route", [(q(0.99), "{{route}}")], 16, 4, 8, unit="s")
ts("Requests/s per route", [("sum by (route) (rate(http_requests_total[5m]))", "{{route}}")], 0, 12)
ts("Errors/s (5xx vs 4xx; 401 and 403 split out)", [
    ('sum(rate(http_requests_total{status_class="5xx"}[5m]))', "5xx"), ('sum(rate(http_requests_total{status_class="4xx",status!~"401|403"}[5m]))', "4xx (other)"),
    ('sum(rate(http_requests_total{status="401"}[5m]))', "401"), ('sum(rate(http_requests_total{status="403"}[5m]))', "403")], 12, 12)
ts("Logins: success vs failure", [("sum by (method, result) (rate(aegis_logins_total[5m]))", "{{method}} {{result}}")], 0, 20)
ts("Tokens issued", [("sum by (grant_type) (rate(aegis_tokens_issued_total[5m]))", "{{grant_type}}")], 12, 20)
ts("Refresh-token reuse detections (family revoked)", [("rate(aegis_refresh_token_reuse_total[5m])", "reuse/s")], 0, 28)
ts("Rate-limit hits / authz denied", [("sum by (route) (rate(aegis_rate_limit_hits_total[5m]))", "rate-limited {{route}}"), ("sum by (rule) (rate(aegis_authz_denied_total[5m]))", "denied {{rule}}")], 12, 28)
ts("DB query latency p95 per model", [("histogram_quantile(0.95, sum by (le, model) (rate(aegis_db_query_duration_seconds_bucket[5m])))", "{{model}}")], 0, 36, unit="s")
ts("DB pool connections", [("aegis_db_pool_connections", "{{state}}")], 12, 36)
# PHASE2-PANELS
exec(open(os.path.join(os.path.dirname(__file__), "phase2-panels.py")).read()) if os.path.exists(os.path.join(os.path.dirname(__file__), "phase2-panels.py")) else None

out = os.path.join(os.path.dirname(__file__), "grafana/dashboards/aegis.json")
json.dump({"uid": "aegis-overview", "title": "Aegis Overview", "schemaVersion": 39, "version": 1, "refresh": "15s", "time": {"from": "now-1h", "to": "now"},
           "panels": [dict(p, id=i + 1) for i, p in enumerate(panels)]}, open(out, "w"), indent=1)
print("wrote", out)
