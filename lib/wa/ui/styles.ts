/** Shared CSS injected into every EchoLang Shadow DOM root. Dark theme follows WhatsApp's `.dark` class. */
export const BASE_CSS = `
:host {
  --el-accent: #7c3aed;
  --el-accent-fg: #ffffff;
  --el-bg: #ffffff;
  --el-bg-soft: #f3f4f6;
  --el-fg: #111b21;
  --el-muted: #667781;
  --el-border: #d1d7db;
  --el-ok: #067647;
  --el-fail: #b42318;
  --el-rec: #ea0038;
  --el-shadow: 0 6px 24px rgba(11, 20, 26, .18);
  all: initial;
  font: 14px/1.45 "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif;
  color: var(--el-fg);
}
:host-context(.dark) {
  --el-bg: #233138;
  --el-bg-soft: #182229;
  --el-fg: #e9edef;
  --el-muted: #8696a0;
  --el-border: #3b4a54;
  --el-shadow: 0 6px 24px rgba(0, 0, 0, .5);
}
* { box-sizing: border-box; font: inherit; }
[hidden] { display: none !important; }
:host([hidden]) { display: none !important; }

.el-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  border: 1px solid var(--el-border); background: var(--el-bg); color: var(--el-fg);
  border-radius: 18px; padding: 6px 14px; cursor: pointer; white-space: nowrap;
}
.el-btn:hover { border-color: var(--el-accent); }
.el-btn:disabled { opacity: .5; cursor: default; }
.el-btn.primary { background: var(--el-accent); border-color: var(--el-accent); color: var(--el-accent-fg); }
.el-btn.danger { color: var(--el-fail); }
.el-btn.small { padding: 3px 10px; font-size: 12.5px; }

.el-icon-btn {
  width: 36px; height: 36px; border-radius: 50%; border: none; background: transparent;
  color: var(--el-muted); display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.el-icon-btn:hover { background: var(--el-bg-soft); color: var(--el-fg); }
.el-icon-btn.active { color: var(--el-accent); }
.el-icon-btn.recording { color: #fff; background: var(--el-rec); animation: el-pulse 1.2s ease-in-out infinite; }
.el-icon-btn svg, .el-btn svg { width: 22px; height: 22px; fill: currentColor; flex: none; }
.el-btn svg { width: 16px; height: 16px; }

.el-pill {
  display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--el-border);
  background: var(--el-bg); color: var(--el-muted); border-radius: 12px; padding: 1px 9px;
  font-size: 12px; cursor: pointer;
}
.el-pill:hover { color: var(--el-accent); border-color: var(--el-accent); }

.el-panel {
  background: var(--el-bg); color: var(--el-fg); border: 1px solid var(--el-border);
  border-radius: 12px; box-shadow: var(--el-shadow); padding: 12px 14px;
}
.el-card {
  margin-top: 6px; padding: 8px 10px; border-radius: 8px; background: var(--el-bg-soft);
  border-left: 3px solid var(--el-accent); font-size: 13.5px; max-width: 100%; white-space: pre-wrap; word-break: break-word;
}
.el-label { font-size: 12px; color: var(--el-muted); margin: 8px 0 3px; }
.el-tag { font-size: 11px; font-weight: 600; color: var(--el-accent); letter-spacing: .3px; }
.el-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.el-row.end { justify-content: flex-end; }
.el-muted { color: var(--el-muted); }
.el-error { color: var(--el-fail); }
.el-link { color: var(--el-accent); cursor: pointer; text-decoration: underline; background: none; border: none; padding: 0; }

textarea, select {
  width: 100%; border: 1px solid var(--el-border); background: var(--el-bg-soft); color: var(--el-fg);
  border-radius: 8px; padding: 7px 9px; outline: none;
}
textarea { resize: vertical; min-height: 70px; }
textarea:focus, select:focus { border-color: var(--el-accent); }
select { width: auto; max-width: 220px; padding: 5px 8px; }
audio { width: 100%; height: 36px; margin-top: 8px; }

.el-toast {
  display: flex; align-items: center; gap: 12px; max-width: 520px; padding: 10px 14px; border-radius: 10px;
  background: #1f2c34; color: #e9edef; box-shadow: var(--el-shadow); font-size: 13.5px; pointer-events: auto;
  animation: el-in .18s ease-out;
}
.el-toast.error { background: #5c1414; }
.el-toast.success { background: #0b4f3a; }
.el-toast .el-link { color: #a78bfa; white-space: nowrap; }

.el-popover {
  position: absolute; bottom: 44px; right: 0; width: 290px; z-index: 2;
}
.el-check { display: flex; gap: 8px; align-items: flex-start; margin-top: 10px; cursor: pointer; }
.el-check input { margin-top: 3px; accent-color: var(--el-accent); }

.el-spinner {
  width: 16px; height: 16px; border: 2px solid var(--el-border); border-top-color: var(--el-accent);
  border-radius: 50%; animation: el-spin .8s linear infinite; flex: none;
}
.el-progress { height: 6px; border-radius: 3px; background: var(--el-bg-soft); overflow: hidden; flex: 1; min-width: 120px; }
.el-progress > div { height: 100%; width: 0; background: var(--el-accent); transition: width .2s linear; }
.el-level { height: 6px; border-radius: 3px; background: var(--el-bg-soft); overflow: hidden; flex: 1; min-width: 100px; }
.el-level > div { height: 100%; width: 0; background: #22c55e; }
.el-timer { font-variant-numeric: tabular-nums; font-weight: 600; }
.el-rec-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--el-rec); animation: el-pulse 1.2s ease-in-out infinite; }

@keyframes el-spin { to { transform: rotate(360deg); } }
@keyframes el-pulse { 50% { opacity: .55; } }
@keyframes el-in { from { transform: translateY(8px); opacity: 0; } }
`;
