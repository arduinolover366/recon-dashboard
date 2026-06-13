from flask import Flask, Response, request, jsonify
from flask_cors import CORS
import subprocess
import os
import json
import re

app = Flask(__name__)
CORS(app)

GOBIN = "/home/wsl_kali/go/bin"

def tool_path(name):
    return os.path.join(GOBIN, name)

@app.route("/api/tools-status", methods=["GET"])
def tools_status():
    tools = ["subfinder", "httpx", "naabu", "katana"]
    return jsonify({t: os.path.exists(tool_path(t)) for t in tools})

def extract_url(httpx_line):
    m = re.match(r'(https?://[^\s\[]+)', httpx_line)
    return m.group(1) if m else None

def extract_host(httpx_line):
    url = extract_url(httpx_line)
    if url:
        m = re.match(r'https?://([^/:]+)', url)
        return m.group(1) if m else None
    return None

@app.route("/api/pipeline", methods=["POST"])
def run_pipeline():
    data = request.get_json()
    domain = data.get("domain", "").strip()
    if not domain:
        return jsonify({"error": "No domain provided"}), 400

    def stream():
        # ── 1. SUBFINDER ──────────────────────────────────
        yield f"data: {json.dumps({'tool': 'subfinder', 'status': 'running'})}\n\n"
        subdomains = []
        try:
            proc = subprocess.Popen(
                [tool_path("subfinder"), "-d", domain, "-silent"],
                stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
            )
            for line in proc.stdout:
                line = line.strip()
                if line:
                    subdomains.append(line)
                    yield f"data: {json.dumps({'tool': 'subfinder', 'line': line})}\n\n"
            proc.wait()
        except Exception as e:
            yield f"data: {json.dumps({'tool': 'subfinder', 'error': str(e)})}\n\n"

        if not subdomains:
            subdomains = [domain]

        yield f"data: {json.dumps({'tool': 'subfinder', 'done': True, 'count': len(subdomains)})}\n\n"

        # ── 2. HTTPX ──────────────────────────────────────
        yield f"data: {json.dumps({'tool': 'httpx', 'status': 'running'})}\n\n"
        live_hosts = []
        try:
            inp = "\n".join(subdomains).encode()
            proc = subprocess.Popen(
                [tool_path("httpx"), "-silent", "-status-code", "-title", "-tech-detect"],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE
            )
            stdout, _ = proc.communicate(input=inp, timeout=120)
            for line in stdout.decode(errors="replace").splitlines():
                line = line.strip()
                if line:
                    live_hosts.append(line)
                    yield f"data: {json.dumps({'tool': 'httpx', 'line': line})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'tool': 'httpx', 'error': str(e)})}\n\n"

        yield f"data: {json.dumps({'tool': 'httpx', 'done': True, 'count': len(live_hosts)})}\n\n"

        # ── 3. NAABU ──────────────────────────────────────
        yield f"data: {json.dumps({'tool': 'naabu', 'status': 'running'})}\n\n"
        naabu_count = 0
        try:
            hosts = [extract_host(l) for l in live_hosts if extract_host(l)]
            if not hosts:
                hosts = [domain]
            inp = "\n".join(hosts).encode()
            proc = subprocess.Popen(
                [tool_path("naabu"), "-silent", "-top-ports", "100"],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE
            )
            stdout, _ = proc.communicate(input=inp, timeout=180)
            for line in stdout.decode(errors="replace").splitlines():
                line = line.strip()
                if line:
                    naabu_count += 1
                    yield f"data: {json.dumps({'tool': 'naabu', 'line': line})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'tool': 'naabu', 'error': str(e)})}\n\n"

        yield f"data: {json.dumps({'tool': 'naabu', 'done': True, 'count': naabu_count})}\n\n"

        # ── 4. KATANA ─────────────────────────────────────
        yield f"data: {json.dumps({'tool': 'katana', 'status': 'running'})}\n\n"
        katana_count = 0
        try:
            urls = [extract_url(l) for l in live_hosts if extract_url(l)]
            if not urls:
                urls = [f"https://{domain}"]
            for url in urls[:5]:  # limit to 5 to keep demo fast
                proc = subprocess.Popen(
                    [tool_path("katana"), "-u", url, "-silent", "-depth", "2"],
                    stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
                )
                for line in proc.stdout:
                    line = line.strip()
                    if line:
                        katana_count += 1
                        yield f"data: {json.dumps({'tool': 'katana', 'line': line})}\n\n"
                proc.wait(timeout=60)
        except Exception as e:
            yield f"data: {json.dumps({'tool': 'katana', 'error': str(e)})}\n\n"

        yield f"data: {json.dumps({'tool': 'katana', 'done': True, 'count': katana_count})}\n\n"
        yield f"data: {json.dumps({'pipeline': 'done'})}\n\n"

    return Response(stream(), mimetype="text/event-stream",
                    headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
