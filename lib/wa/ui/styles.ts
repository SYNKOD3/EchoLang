/**
 * Shared CSS for every EchoLang Shadow DOM root inside WhatsApp Web.
 * Tokens mirror WhatsApp's own light/dark palettes; the theme is set per host by syncTheme().
 */
export const BASE_CSS = `
:host {
  --el-font: "Segoe UI", "Helvetica Neue", Helvetica, "Lucida Grande", Arial, Ubuntu, Cantarell, "Fira Sans", sans-serif;
  --el-panel: #ffffff;
  --el-panel-2: #f7f8fa;
  --el-input: #f0f2f5;
  --el-hover: rgba(11, 20, 26, .05);
  --el-border: #e9edef;
  --el-text: #111b21;
  --el-muted: #667781;
  --el-icon: #54656f;
  --el-green: #1daa61;
  --el-green-text: #008069;
  --el-on-green: #ffffff;
  --el-green-tint: rgba(29, 170, 97, .12);
  --el-bubble-in: #ffffff;
  --el-bubble-out: #d9fdd3;
  --el-danger: #ea0038;
  --el-rec: #ea0038;
  --el-shadow: 0 1px .5px rgba(11, 20, 26, .13);
  --el-shadow-pop: 0 2px 5px 0 rgba(11, 20, 26, .26), 0 2px 10px 0 rgba(11, 20, 26, .16);
  --el-toast: #3b4a54;
  --el-wallpaper: #efeae2;
  --el-played: #00a884;
  --el-unplayed: rgba(11, 20, 26, .25);
  all: initial;
  color-scheme: light;
  font: 14.2px/1.45 var(--el-font);
  color: var(--el-text);
  -webkit-font-smoothing: antialiased;
}
:host([data-theme="dark"]) {
  --el-panel: #1d1f1f;
  --el-panel-2: #242626;
  --el-input: #2e2f2f;
  --el-hover: rgba(255, 255, 255, .06);
  --el-border: #2e2f2f;
  --el-text: #fafafa;
  --el-muted: #a5a5a5;
  --el-icon: #c7c7c7;
  --el-green: #21c063;
  --el-green-text: #21c063;
  --el-on-green: #0a0a0a;
  --el-green-tint: rgba(33, 192, 99, .15);
  --el-bubble-in: #242626;
  --el-bubble-out: #144d37;
  --el-danger: #f15c6d;
  --el-shadow: 0 1px .5px rgba(0, 0, 0, .35);
  --el-shadow-pop: 0 2px 5px rgba(0, 0, 0, .5), 0 6px 20px rgba(0, 0, 0, .45);
  --el-toast: #e9edef;
  --el-wallpaper: #161717;
  --el-played: #21c063;
  --el-unplayed: rgba(255, 255, 255, .3);
  color-scheme: dark;
}
:host([hidden]) { display: none !important; }
* { box-sizing: border-box; font: inherit; }
[hidden] { display: none !important; }
svg { fill: currentColor; flex: none; }

/* Buttons: WhatsApp pills and round icon buttons. */
.el-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap;
  border: 1px solid var(--el-border); background: transparent; color: var(--el-green-text);
  border-radius: 24px; padding: 7px 16px; cursor: pointer; font-weight: 500; font-size: 14px;
  transition: background .15s, border-color .15s, transform .05s; text-decoration: none;
}
.el-btn:hover { background: var(--el-green-tint); border-color: transparent; }
.el-btn:active { transform: scale(.97); }
.el-btn:disabled { opacity: .45; cursor: default; }
.el-btn.primary { background: var(--el-green); border-color: var(--el-green); color: var(--el-on-green); }
.el-btn.primary:hover { filter: brightness(1.07); }
.el-btn.ghost { border-color: transparent; color: var(--el-muted); }
.el-btn.ghost:hover { background: var(--el-hover); color: var(--el-text); }
.el-btn svg { width: 18px; height: 18px; }

.el-icon-btn {
  width: 36px; height: 36px; border-radius: 50%; border: none; background: transparent; padding: 0;
  color: var(--el-icon); display: inline-flex; align-items: center; justify-content: center; cursor: pointer;
}
.el-icon-btn:hover { background: var(--el-hover); }
.el-icon-btn svg { width: 22px; height: 22px; }

/* Text link (green, like WhatsApp's "Read more"). */
.el-link { color: var(--el-green-text); cursor: pointer; background: none; border: none; padding: 0; font-weight: 500; font-size: 13px;
  display: inline-flex; align-items: center; gap: 4px; }
.el-link:hover { text-decoration: underline; }
.el-link svg { width: 16px; height: 16px; }

/* Panels: WhatsApp popups and menus. */
.el-panel { background: var(--el-panel); color: var(--el-text); border-radius: 12px; box-shadow: var(--el-shadow-pop); }
.el-label { font-size: 13px; color: var(--el-green-text); font-weight: 500; margin: 12px 0 6px; display: flex; align-items: center; gap: 6px; }
.el-tag { font-size: 11px; font-weight: 600; letter-spacing: .4px; color: var(--el-green-text); background: var(--el-green-tint); border-radius: 10px; padding: 1px 7px; }
.el-muted { color: var(--el-muted); }
.el-error { color: var(--el-danger); display: flex; gap: 8px; align-items: flex-start; }
.el-error svg { width: 20px; height: 20px; margin-top: 1px; }

textarea, select {
  width: 100%; color: var(--el-text); background: var(--el-input); border: none; border-radius: 8px;
  padding: 9px 12px; outline: none; box-shadow: inset 0 -2px 0 transparent; transition: box-shadow .15s;
}
textarea { resize: none; min-height: 64px; max-height: 180px; line-height: 1.45; font-size: 14.5px; }
textarea:focus, select:focus { box-shadow: inset 0 -2px 0 var(--el-green); }
select { width: auto; max-width: 230px; padding: 6px 10px; cursor: pointer; font-size: 13.5px; }

/* WhatsApp switch. */
.el-switch { position: relative; width: 34px; height: 14px; flex: none; margin-top: 4px; }
.el-switch input { position: absolute; inset: -6px; opacity: 0; margin: 0; cursor: pointer; z-index: 1; }
.el-switch i { position: absolute; inset: 0; border-radius: 7px; background: var(--el-muted); opacity: .5; transition: background .2s, opacity .2s; }
.el-switch b { position: absolute; top: -3px; left: -2px; width: 20px; height: 20px; border-radius: 50%; background: #f8f9fa;
  box-shadow: 0 1px 3px rgba(0,0,0,.4); transition: transform .2s, background .2s; }
.el-switch input:checked ~ i { background: var(--el-green); opacity: .45; }
.el-switch input:checked ~ b { transform: translateX(18px); background: var(--el-green); }

/* Spinner: WhatsApp's green ring. */
.el-spinner { width: 20px; height: 20px; flex: none; border-radius: 50%; border: 2.5px solid var(--el-green-tint);
  border-top-color: var(--el-green); animation: el-spin .8s linear infinite; }

/* Toasts: WhatsApp snackbar. */
.el-toast {
  display: flex; align-items: center; gap: 14px; max-width: 540px; padding: 12px 10px 12px 18px; border-radius: 8px;
  background: var(--el-toast); color: #fff; box-shadow: var(--el-shadow-pop); font-size: 14px; pointer-events: auto;
  animation: el-in .2s ease-out;
}
:host([data-theme="dark"]) .el-toast { color: #111b21; }
.el-toast.error { background: #c4314b; color: #fff; }
.el-toast .el-link { color: #25d366; }
:host([data-theme="dark"]) .el-toast:not(.error) .el-link { color: #008069; }
.el-toast.error .el-link { color: #fff; }
.el-toast .msg { flex: 1; white-space: pre-line; }
.el-toast > svg { width: 20px; height: 20px; }
.el-toast .el-link { font-size: 14px; text-transform: uppercase; letter-spacing: .3px; }
.el-toast .x { width: 30px; height: 30px; color: inherit; opacity: .75; }
.el-toast .x:hover { opacity: 1; background: rgba(255, 255, 255, .12); }
.el-toast .x svg { width: 18px; height: 18px; }

@keyframes el-spin { to { transform: rotate(360deg); } }
@keyframes el-pulse { 50% { opacity: .55; } }
@keyframes el-in { from { transform: translateY(10px); opacity: 0; } }
`;
