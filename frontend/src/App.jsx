import { useState, useRef, useEffect } from "react";

const API = "http://localhost:5000";

const TOOLS = [
  { id: "subfinder", label: "Subfinder", desc: "Passive subdomain enumeration", color: "#7c3aed", colorBg: "#ede9fe" },
  { id: "httpx",     label: "HTTPx",     desc: "HTTP probe — status, title, tech", color: "#0369a1", colorBg: "#e0f2fe" },
  { id: "naabu",     label: "Naabu",     desc: "Port scanner (top 100 ports)", color: "#b45309", colorBg: "#fef3c7" },
  { id: "katana",    label: "Katana",    desc: "Web crawler — endpoints & URLs", color: "#065f46", colorBg: "#d1fae5" },
];

const initState = () =>
  Object.fromEntries(TOOLS.map(t => [t.id, { status: "waiting", lines: [], count: 0, error: null }]));

function getLineColor(line, toolId) {
  if (toolId === "httpx") {
    if (line.includes("[200]")) return "#16a34a";
    if (line.includes("[301]") || line.includes("[302]")) return "#d97706";
    if (line.includes("[403]")) return "#dc2626";
    if (line.includes("[404]")) return "var(--color-text-secondary)";
    if (line.includes("[500]")) return "#dc2626";
  }
  if (toolId === "naabu") {
    if (line.includes(":80") || line.includes(":443")) return "#16a34a";
    if (line.match(/:22\b|:21\b|:3306\b|:5432\b/)) return "#dc2626";
  }
  return "var(--color-text-primary)";
}

function ToolPanel({ tool, state }) {
  const outputRef = useRef(null);
  const { status, lines, count, error } = state;

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [lines]);

  return (
    <div style={{
      background: "var(--color-background-primary)",
      border: `0.5px solid ${status === "running" ? tool.color : "var(--color-border-tertiary)"}`,
      borderRadius: "var(--border-radius-lg)",
      overflow: "hidden",
      marginBottom: "1rem",
      opacity: status === "waiting" ? 0.45 : 1,
      transition: "opacity 0.3s, border-color 0.3s",
    }}>
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0.75rem 1.25rem",
        borderBottom: "0.5px solid var(--color-border-tertiary)",
        background: "var(--color-background-secondary)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span style={{
            background: tool.colorBg,
            color: tool.color,
            borderRadius: "6px",
            padding: "3px 8px",
            fontSize: "12px",
            fontWeight: 500,
          }}>
            {tool.label}
          </span>
          <span style={{ fontSize: "13px", color: "var(--color-text-secondary)" }}>
            {tool.desc}
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {status === "running" && (
            <span style={{ fontSize: "12px", color: tool.color, fontFamily: "var(--font-mono)" }}>
              running...
            </span>
          )}
          {status === "done" && (
            <span style={{
              background: "#d1fae5", color: "#065f46",
              borderRadius: "4px", padding: "2px 8px", fontSize: "12px", fontWeight: 500,
            }}>
              {count} results
            </span>
          )}
          {status === "error" && (
            <span style={{
              background: "#fee2e2", color: "#991b1b",
              borderRadius: "4px", padding: "2px 8px", fontSize: "12px",
            }}>
              error
            </span>
          )}
          {status === "waiting" && (
            <span style={{ fontSize: "12px", color: "var(--color-text-tertiary)" }}>waiting</span>
          )}
          {lines.length > 0 && (
            <button
              onClick={() => navigator.clipboard.writeText(lines.join("\n"))}
              style={{ fontSize: "12px", padding: "3px 10px", cursor: "pointer" }}
            >
              copy
            </button>
          )}
        </div>
      </div>

      <div ref={outputRef} style={{
        fontFamily: "var(--font-mono)",
        fontSize: "12px",
        lineHeight: "1.6",
        padding: "0.75rem 1.25rem",
        minHeight: "70px",
        maxHeight: "240px",
        overflowY: "auto",
        color: "var(--color-text-primary)",
        whiteSpace: "pre-wrap",
        wordBreak: "break-all",
      }}>
        {status === "waiting" && (
          <span style={{ color: "var(--color-text-tertiary)" }}>— waiting for previous step</span>
        )}
        {status === "running" && lines.length === 0 && (
          <span style={{ color: "var(--color-text-secondary)" }}>scanning...</span>
        )}
        {error && <span style={{ color: "#dc2626" }}>{error}</span>}
        {lines.map((line, i) => (
          <div key={i} style={{ color: getLineColor(line, tool.id) }}>{line}</div>
        ))}
        {status === "running" && lines.length > 0 && (
          <span style={{ color: "var(--color-text-tertiary)" }}>●</span>
        )}
      </div>
    </div>
  );
}

export default function App() {
  const [domain, setDomain] = useState("");
  const [toolStatus, setToolStatus] = useState({});
  const [toolStates, setToolStates] = useState(initState());
  const [running, setRunning] = useState(false);
  const [pipelineDone, setPipelineDone] = useState(false);

  useEffect(() => {
    fetch(`${API}/api/tools-status`)
      .then(r => r.json())
      .then(setToolStatus)
      .catch(() => {});
  }, []);

  const handleRun = async () => {
    if (!domain.trim() || running) return;
    setToolStates(initState());
    setPipelineDone(false);
    setRunning(true);

    try {
      const res = await fetch(`${API}/api/pipeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain: domain.trim() }),
      });

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop();

        for (const part of parts) {
          const dataLine = part.replace(/^data: /, "").trim();
          if (!dataLine) continue;
          try {
            const evt = JSON.parse(dataLine);

            if (evt.pipeline === "done") {
              setPipelineDone(true);
              setRunning(false);
              continue;
            }

            if (!evt.tool) continue;

            setToolStates(prev => {
              const tool = { ...prev[evt.tool] };
              if (evt.status === "running") tool.status = "running";
              if (evt.line) tool.lines = [...tool.lines, evt.line];
              if (evt.done) { tool.status = "done"; tool.count = evt.count; }
              if (evt.error) { tool.error = evt.error; tool.status = "error"; }
              return { ...prev, [evt.tool]: tool };
            });
          } catch {}
        }
      }
    } catch {
      setRunning(false);
    }
  };

  return (
    <div style={{
      maxWidth: "860px",
      margin: "0 auto",
      padding: "2rem 1.5rem",
      fontFamily: "var(--font-sans)",
    }}>
      <div style={{ marginBottom: "2rem" }}>
        <h1 style={{
          fontSize: "20px", fontWeight: 500, margin: "0 0 4px",
          color: "var(--color-text-primary)", letterSpacing: "-0.3px",
        }}>
          recon dashboard
        </h1>
        <p style={{ fontSize: "14px", color: "var(--color-text-secondary)", margin: 0 }}>
          subfinder → httpx → naabu → katana
        </p>
      </div>

      <div style={{ display: "flex", gap: "10px", marginBottom: "1.5rem", alignItems: "center" }}>
        <input
          type="text"
          placeholder="target domain — e.g. testphp.vulnweb.com"
          value={domain}
          onChange={e => setDomain(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") handleRun(); }}
          disabled={running}
          style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: "14px" }}
        />
        {!running && pipelineDone && (
          <button
            onClick={() => { setToolStates(initState()); setPipelineDone(false); }}
            style={{ fontSize: "13px", padding: "6px 12px", cursor: "pointer" }}
          >
            reset
          </button>
        )}
        <button
          onClick={handleRun}
          disabled={!domain.trim() || running}
          style={{
            fontSize: "13px",
            padding: "6px 16px",
            cursor: domain.trim() && !running ? "pointer" : "not-allowed",
            background: running ? "transparent" : "#7c3aed",
            color: running ? "#888" : "#fff",
            border: `0.5px solid ${running ? "#333" : "#7c3aed"}`,
            borderRadius: "var(--border-radius-md)",
            fontWeight: 500,
            whiteSpace: "nowrap",
          }}
        >
          {running ? "running..." : "▶ run pipeline"}
        </button>
      </div>

      {Object.keys(toolStatus).length > 0 && (
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "1.5rem" }}>
          {TOOLS.map(t => (
            <span key={t.id} style={{
              fontSize: "12px", padding: "3px 10px", borderRadius: "4px",
              background: toolStatus[t.id] ? "#d1fae5" : "#fee2e2",
              color: toolStatus[t.id] ? "#065f46" : "#991b1b",
              fontFamily: "var(--font-mono)",
            }}>
              {toolStatus[t.id] ? "✓" : "✗"} {t.id}
            </span>
          ))}
        </div>
      )}

      {TOOLS.map(tool => (
        <ToolPanel key={tool.id} tool={tool} state={toolStates[tool.id]} />
      ))}

      {pipelineDone && (
        <div style={{
          textAlign: "center", padding: "1rem",
          fontSize: "13px", color: "#16a34a", fontFamily: "var(--font-mono)",
        }}>
          ✓ pipeline complete
        </div>
      )}

      <p style={{
        fontSize: "12px", color: "var(--color-text-tertiary)",
        marginTop: "1rem", fontFamily: "var(--font-mono)",
      }}>
        only scan domains you own or have explicit permission to test
      </p>
    </div>
  );
}
