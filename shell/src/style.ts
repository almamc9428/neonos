// Turns a theme + performance settings into GTK CSS.
// Low-End: flat, crisp, cheap to draw. High-End: floating glass, neon glow,
// gradients and keyframe animations. Both use the same theme colours.
import type { Effective } from './config.js';

function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a.toFixed(2)})`;
}

const DURATION: Record<string, number> = { disabled: 0, minimal: 90, balanced: 160, advanced: 240 };

interface Look {
  c: Effective['theme']['colors']; r: number; alpha: number; ms: number; glow: boolean; fancy: boolean;
  grad: string; gradSoft: string; trans: string;
}

function look(e: Effective): Look {
  const c = e.theme.colors;
  const s = e.settings;
  const ms = Math.round(DURATION[s.animations] / Math.max(s.animation_speed, 0.25));
  return {
    c, r: s.corner_radius, alpha: s.transparency, ms,
    glow: e.theme.glow && s.shadows,
    fancy: s.animations === 'advanced' || s.animations === 'balanced',
    grad: `linear-gradient(90deg, ${c.accent}, ${c.accent2})`,
    gradSoft: `linear-gradient(135deg, ${rgba(c.accent, 0.22)}, ${rgba(c.accent2, 0.22)})`,
    trans: ms > 0 ? `transition: all ${ms}ms cubic-bezier(.2,.9,.3,1.2);` : 'transition: none;',
  };
}

export function buildCss(e: Effective): string {
  const L = look(e);
  const { c, r, alpha, ms, glow, fancy } = L;
  const s = e.settings;
  const scale = s.dock_magnify ? s.dock_hover_scale : Math.min(s.dock_hover_scale, 1.1);
  const lift = Math.round((scale - 1) * e.dock.icon_size * 0.5);
  const move = { bottom: `translateY(-${lift}px)`, top: `translateY(${lift}px)`, left: `translateX(${lift}px)`, right: `translateX(-${lift}px)` }[e.dock.position];
  const floating = alpha < 0.9; // High-End glass style: bar floats as a pill
  const neon = (a: number, px: number) => (glow ? `0 0 ${px}px ${rgba(c.accent, a)},` : '');

  return `
* { font-family: "${e.theme.font}", "Inter", "Cantarell", sans-serif; }
window.neon-layer, window.neon-layer > * { background: transparent; }
window.neon-preview { background: ${c.bg}; }
${fancy ? `
@keyframes neon-breathe { 0% { text-shadow: 0 0 4px ${rgba(c.accent, 0.5)}; } 50% { text-shadow: 0 0 12px ${rgba(c.accent, 0.95)}, 0 0 22px ${rgba(c.accent2, 0.5)}; } 100% { text-shadow: 0 0 4px ${rgba(c.accent, 0.5)}; } }
@keyframes neon-pop { from { opacity: 0; transform: scale(0.96) translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes neon-slide { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }` : ''}

/* ---------- top bar ---------- */
.topbar {
  background-image: linear-gradient(180deg, ${rgba(c.surface, alpha)}, ${rgba(c.bg, alpha)});
  color: ${c.fg}; min-height: 32px; padding: 0 8px; font-size: 10.5pt;
  ${floating
    ? `margin: 6px 10px 0 10px; border-radius: ${r + 4}px; border: 1px solid ${rgba(c.accent, 0.35)};
       box-shadow: ${neon(0.25, 18)} inset 0 1px ${rgba(c.fg, 0.08)}, 0 6px 20px rgba(0,0,0,.45);`
    : `border-bottom: 1px solid ${rgba(c.accent, 0.35)}; box-shadow: 0 1px 8px ${rgba(c.accent, 0.12)};`}
}
.topbar button, .topbar menubutton > button { background: transparent; color: ${c.fg}; border: none;
  box-shadow: none; padding: 2px 10px; min-height: 24px; border-radius: ${Math.min(r, 10)}px; ${L.trans} }
.topbar button:hover, .topbar menubutton > button:hover { background-image: ${L.gradSoft}; }
.topbar menubutton > button:checked { background-image: ${L.gradSoft}; box-shadow: inset 0 0 0 1px ${rgba(c.accent, 0.4)}; }
.topbar .logo { color: ${c.accent}; font-weight: 900; letter-spacing: 2px;
  text-shadow: 0 0 6px ${rgba(c.accent, glow ? 0.8 : 0.3)}; ${fancy && glow ? 'animation: neon-breathe 3.5s ease-in-out infinite;' : ''} }
.topbar .apps-btn image { color: ${c.accent2}; }
.topbar .stat { padding: 0 2px; }
.topbar .stat image { color: ${c.accent}; -gtk-icon-shadow: 0 0 4px ${rgba(c.accent, glow ? 0.7 : 0)}; }
.topbar .stat-text { font-family: "${e.theme.mono_font}", monospace; font-size: 9.5pt; color: ${c.fg}; }
.topbar .stat.dim image, .topbar .stat.dim .stat-text { color: ${c.muted}; }
.topbar .stat.hot image, .topbar .stat.hot .stat-text { color: ${c.danger}; }
.topbar .stat.profile-low image, .topbar .stat.profile-low .stat-text { color: ${c.ok}; font-weight: 700; }
.topbar .stat.profile-high image, .topbar .stat.profile-high .stat-text { color: ${c.accent2}; font-weight: 700; text-shadow: 0 0 6px ${rgba(c.accent2, glow ? 0.8 : 0)}; }
.topbar .clock { font-weight: 700; letter-spacing: 0.5px; }
.spark { margin-left: 2px; }

/* ---------- popovers / quick settings ---------- */
popover > contents { background-image: linear-gradient(160deg, ${rgba(c.surface, Math.max(alpha, 0.95))}, ${rgba(c.bg, Math.max(alpha, 0.97))});
  color: ${c.fg}; border: 1px solid ${rgba(c.accent, 0.4)}; border-radius: ${r + 2}px; padding: 12px;
  box-shadow: ${neon(0.25, 24)} 0 12px 32px rgba(0,0,0,.5); }
popover > arrow { background: ${c.surface}; border: 1px solid ${rgba(c.accent, 0.4)}; }
${fancy ? 'popover > contents { animation: neon-slide 160ms ease-out; }' : ''}
popover label { color: ${c.fg}; }
popover .dim { color: ${c.muted}; font-size: 9pt; }
popover .title { font-weight: 800; font-size: 11.5pt; color: ${c.accent}; letter-spacing: 1px; text-shadow: 0 0 8px ${rgba(c.accent, glow ? 0.6 : 0)}; }
.qs-tile { background: ${rgba(c.fg, 0.06)}; color: ${c.fg}; border-radius: ${r}px; padding: 10px 12px;
  border: 1px solid ${rgba(c.fg, 0.08)}; box-shadow: none; ${L.trans} }
.qs-tile:hover { background: ${rgba(c.fg, 0.11)}; border-color: ${rgba(c.accent, 0.4)}; }
.qs-tile:checked, .qs-tile.on { background-image: ${L.grad}; color: ${c.bg}; border-color: transparent; font-weight: 700;
  box-shadow: ${glow ? `0 0 14px ${rgba(c.accent, 0.5)}` : 'none'}; }
.qs-tile:checked label, .qs-tile.on label { color: ${c.bg}; }
.menu-row { background: transparent; border: none; box-shadow: none; color: ${c.fg}; padding: 7px 12px; border-radius: ${Math.min(r, 8)}px; ${L.trans} }
.menu-row:hover { background-image: ${L.gradSoft}; padding-left: 16px; }
calendar { background: transparent; color: ${c.fg}; border: none; }
calendar > grid > label.today { background-image: ${L.grad}; color: ${c.bg}; border-radius: 99px; box-shadow: ${glow ? `0 0 10px ${rgba(c.accent, 0.6)}` : 'none'}; }
calendar > grid > label.day-number:hover { background: ${rgba(c.accent, 0.2)}; border-radius: 99px; }
calendar > grid > label.other-month { color: ${rgba(c.fg, 0.25)}; }
calendar > header { color: ${c.accent}; }
scale trough { background: ${rgba(c.fg, 0.12)}; min-height: 6px; border-radius: 3px; }
scale highlight { background-image: ${L.grad}; border-radius: 3px; ${glow ? `box-shadow: 0 0 8px ${rgba(c.accent, 0.6)};` : ''} }
scale slider { background: ${c.fg}; min-width: 16px; min-height: 16px; border-radius: 8px; box-shadow: 0 0 0 3px ${rgba(c.accent, 0.35)}; }

/* ---------- dock ---------- */
.dock { background-image: linear-gradient(180deg, ${rgba(c.surface, alpha)}, ${rgba(c.bg, alpha)});
  border: 1px solid ${rgba(c.accent, 0.38)}; border-radius: ${r + 8}px; padding: 7px;
  box-shadow: ${neon(0.35, 26)} inset 0 1px ${rgba(c.fg, 0.10)}, 0 10px 34px rgba(0,0,0,.55); }
.dock-item { padding: 5px; border-radius: ${Math.max(r - 2, 6)}px; border: 1px solid transparent; ${ms > 0 ? `transition: transform ${ms}ms cubic-bezier(.2,.9,.3,1.25), background-color ${ms}ms, box-shadow ${ms}ms;` : ''} }
.dock-item:hover { transform: scale(${scale.toFixed(2)}) ${move}; background-image: ${L.gradSoft}; border-color: ${rgba(c.accent, 0.3)};
  ${glow ? `box-shadow: 0 0 16px ${rgba(c.accent, 0.45)};` : ''} }
.dock-item:active { transform: scale(${Math.max(1, scale - 0.15).toFixed(2)}) ${move}; }
.dock-item.drop-target { background: ${rgba(c.accent2, 0.35)}; }
.dock-sep { background-image: linear-gradient(180deg, transparent, ${rgba(c.accent, 0.6)}, transparent); min-width: 1px; min-height: 1px; margin: 6px 4px; }
.dock-handle { min-height: 4px; min-width: 4px; }

/* ---------- launcher ---------- */
.launcher { background-image: linear-gradient(160deg, ${rgba(c.surface, Math.max(alpha, 0.92))}, ${rgba(c.bg, Math.max(alpha, 0.95))});
  color: ${c.fg}; border-radius: ${r + 10}px; border: 1px solid ${rgba(c.accent, 0.5)}; padding: 22px;
  box-shadow: ${glow ? `0 0 50px ${rgba(c.accent, 0.3)}, 0 0 90px ${rgba(c.accent2, 0.15)},` : ''} inset 0 1px ${rgba(c.fg, 0.08)}, 0 20px 60px rgba(0,0,0,.6);
  ${fancy ? 'animation: neon-pop 200ms ease-out;' : ''} }
.l-head { padding-bottom: 6px; border-bottom: 1px solid ${rgba(c.accent, 0.18)}; }
.l-time { font-size: 30pt; font-weight: 900; color: ${c.fg}; letter-spacing: 1px;
  text-shadow: 0 0 ${glow ? 14 : 0}px ${rgba(c.accent, 0.7)}; }
.l-hello { font-size: 12pt; font-weight: 600; color: ${c.accent}; }
.launcher entry { background: ${rgba(c.fg, 0.06)}; color: ${c.fg}; border: 1px solid ${rgba(c.accent, 0.4)};
  border-radius: ${r + 2}px; padding: 10px 14px; font-size: 13pt; caret-color: ${c.accent}; ${L.trans} }
.launcher entry:focus-within { border-color: ${c.accent}; box-shadow: 0 0 0 3px ${rgba(c.accent, 0.18)}${glow ? `, 0 0 16px ${rgba(c.accent, 0.35)}` : ''}; }
.launcher entry image { color: ${c.accent}; }
.launcher .cat { background: transparent; color: ${c.muted}; border: 1px solid transparent; box-shadow: none; padding: 4px 12px; border-radius: 99px; ${L.trans} }
.launcher .cat:hover { color: ${c.fg}; border-color: ${rgba(c.accent, 0.3)}; }
.launcher .cat:checked { background-image: ${L.grad}; color: ${c.bg}; font-weight: 700; ${glow ? `box-shadow: 0 0 12px ${rgba(c.accent, 0.5)};` : ''} }
.launcher flowbox, .launcher scrolledwindow, .launcher viewport { background: transparent; }
.launcher flowboxchild { padding: 10px; border-radius: ${r + 2}px; border: 1px solid transparent; ${L.trans} }
.launcher flowboxchild:hover { background-image: ${L.gradSoft}; border-color: ${rgba(c.accent, 0.25)}; }
.launcher flowboxchild:selected, .launcher flowboxchild:focus { background-image: ${L.gradSoft}; border-color: ${c.accent};
  ${glow ? `box-shadow: 0 0 14px ${rgba(c.accent, 0.4)};` : ''} }
.launcher .tile-label { color: ${c.fg}; font-size: 9.5pt; }
.launcher .hint { color: ${c.muted}; font-size: 9pt; }
.launcher .empty { color: ${c.muted}; font-size: 12pt; }
`;
}

/** CSS for the Settings app (normal window, follows the theme). */
export function settingsCss(e: Effective): string {
  const L = look(e);
  const { c, r, glow, fancy } = L;
  return `
* { font-family: "${e.theme.font}", "Inter", "Cantarell", sans-serif; }
${fancy ? `@keyframes page-in { from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: none; } }` : ''}
window.settings, window.neon-dialog { background-image: radial-gradient(circle at 85% 0%, ${rgba(c.accent2, 0.10)}, transparent 45%), radial-gradient(circle at 30% 100%, ${rgba(c.accent, 0.08)}, transparent 50%); background-color: ${c.bg}; color: ${c.fg}; }
window.neon-dialog { border: 1px solid ${rgba(c.accent, 0.4)}; }
.sidebar { background-image: linear-gradient(180deg, ${c.surface}, ${c.bg}); border-right: 1px solid ${rgba(c.accent, 0.25)}; padding: 14px 10px; }
.sidebar .brand { color: ${c.accent}; font-weight: 900; font-size: 14pt; letter-spacing: 2px; margin: 6px 10px 18px 10px;
  text-shadow: 0 0 ${glow ? 10 : 0}px ${rgba(c.accent, 0.8)}; }
.sidebar list { background: transparent; }
.sidebar row { border-radius: ${Math.min(r, 10)}px; padding: 9px 12px; margin: 2px 0; color: ${c.fg}; border-left: 3px solid transparent; ${L.trans} }
.sidebar row:hover { background: ${rgba(c.accent, 0.10)}; }
.sidebar row:selected { background-image: ${L.gradSoft}; border-left-color: ${c.accent}; color: ${c.fg}; font-weight: 700;
  ${glow ? `box-shadow: 0 0 14px ${rgba(c.accent, 0.25)};` : ''} }
.sidebar row:selected image { color: ${c.accent}; -gtk-icon-shadow: 0 0 6px ${rgba(c.accent, glow ? 0.8 : 0)}; }
.page { ${fancy ? 'animation: page-in 180ms ease-out;' : ''} }
.page-title { font-size: 24pt; font-weight: 900; color: ${c.fg}; letter-spacing: 0.5px; text-shadow: 0 0 ${glow ? 18 : 0}px ${rgba(c.accent, 0.45)}; }
.page-bar { min-height: 3px; min-width: 90px; border-radius: 3px; background-image: ${L.grad}; ${glow ? `box-shadow: 0 0 10px ${rgba(c.accent, 0.7)};` : ''} }
.group-title { font-size: 11pt; font-weight: 800; color: ${c.accent}; margin-top: 8px; letter-spacing: 1.5px; }
.dim { color: ${c.muted}; font-size: 9.5pt; }
.mono { font-family: "${e.theme.mono_font}", monospace; font-size: 9.5pt; color: ${c.fg}; }
.group { background-image: linear-gradient(160deg, ${rgba(c.surface, 1)}, ${rgba(c.surface, 0.75)}); border: 1px solid ${rgba(c.accent, 0.18)};
  border-radius: ${r + 2}px; box-shadow: inset 0 1px ${rgba(c.fg, 0.05)}, 0 6px 18px rgba(0,0,0,.25); ${L.trans} }
.group:hover { border-color: ${rgba(c.accent, 0.38)}; ${glow ? `box-shadow: inset 0 1px ${rgba(c.fg, 0.05)}, 0 0 18px ${rgba(c.accent, 0.12)};` : ''} }
.row { padding: 13px 18px; border-bottom: 1px solid ${rgba(c.fg, 0.06)}; }
.group > .row:last-child { border-bottom: none; }
.row-title { font-weight: 600; color: ${c.fg}; }
.btn { background: ${rgba(c.fg, 0.07)}; color: ${c.fg}; border: 1px solid ${rgba(c.fg, 0.12)}; border-radius: ${Math.min(r, 10)}px; padding: 6px 15px; box-shadow: none; ${L.trans} }
.btn:hover { border-color: ${rgba(c.accent, 0.6)}; background: ${rgba(c.accent, 0.14)}; ${glow ? `box-shadow: 0 0 10px ${rgba(c.accent, 0.3)};` : ''} }
.btn.suggested { background-image: ${L.grad}; color: ${c.bg}; border-color: transparent; font-weight: 800; ${glow ? `box-shadow: 0 0 14px ${rgba(c.accent, 0.45)};` : ''} }
.btn.suggested:hover { box-shadow: 0 0 20px ${rgba(c.accent, 0.7)}; }
.btn.destructive { background: ${rgba(c.danger, 0.12)}; color: ${c.danger}; border-color: ${rgba(c.danger, 0.45)}; }
.btn.destructive:hover { background: ${rgba(c.danger, 0.25)}; box-shadow: 0 0 12px ${rgba(c.danger, 0.35)}; }
switch { background: ${rgba(c.fg, 0.15)}; border-radius: 99px; border: 1px solid ${rgba(c.fg, 0.1)}; ${L.trans} }
switch:checked { background-image: ${L.grad}; ${glow ? `box-shadow: 0 0 10px ${rgba(c.accent, 0.55)};` : ''} }
switch slider { background: ${c.fg}; border-radius: 99px; }
scale trough { background: ${rgba(c.fg, 0.12)}; min-height: 6px; border-radius: 3px; }
scale highlight { background-image: ${L.grad}; border-radius: 3px; ${glow ? `box-shadow: 0 0 8px ${rgba(c.accent, 0.55)};` : ''} }
scale slider { background: ${c.fg}; min-width: 16px; min-height: 16px; border-radius: 8px; box-shadow: 0 0 0 3px ${rgba(c.accent, 0.35)}; }
scale value { color: ${c.accent}; font-family: "${e.theme.mono_font}", monospace; }
levelbar block.filled { background-image: ${L.grad}; border-radius: 4px; ${glow ? `box-shadow: 0 0 8px ${rgba(c.accent, 0.5)};` : ''} }
levelbar block.empty { background: ${rgba(c.fg, 0.1)}; border-radius: 4px; }
entry, passwordentry, dropdown > button { background: ${rgba(c.fg, 0.06)}; color: ${c.fg}; border: 1px solid ${rgba(c.accent, 0.3)}; border-radius: ${Math.min(r, 10)}px; }
entry:focus-within, passwordentry:focus-within { border-color: ${c.accent}; box-shadow: 0 0 0 3px ${rgba(c.accent, 0.18)}; }
checkbutton { color: ${c.fg}; }
checkbutton check:checked { background-image: ${L.grad}; color: ${c.bg}; border-color: transparent; }
.swatch-grid { padding: 14px; }
.swatch { padding: 7px; border-radius: ${r}px; border: 2px solid transparent; ${L.trans} }
.swatch:hover { background: ${rgba(c.accent, 0.08)}; border-color: ${rgba(c.accent, 0.3)}; }
.swatch.active { border-color: ${c.accent}; background: ${rgba(c.accent, 0.12)}; ${glow ? `box-shadow: 0 0 16px ${rgba(c.accent, 0.45)};` : ''} }
.swatch-strip { border-radius: ${Math.max(r - 4, 3)}px; }
.swatch-name { font-size: 9.5pt; color: ${c.fg}; }
.wall { padding: 3px; border-radius: ${r}px; border: 2px solid transparent; ${L.trans} }
.wall:hover { border-color: ${rgba(c.accent, 0.4)}; }
.wall.active { border-color: ${c.accent}; ${glow ? `box-shadow: 0 0 16px ${rgba(c.accent, 0.5)};` : ''} }
.mode-card { background: ${rgba(c.fg, 0.05)}; color: ${c.fg}; border: 1px solid ${rgba(c.fg, 0.1)}; border-radius: ${r + 2}px; padding: 16px; ${L.trans} }
.mode-card:hover { border-color: ${rgba(c.accent, 0.5)}; }
.mode-card:checked { background-image: ${L.gradSoft}; border-color: ${c.accent}; ${glow ? `box-shadow: 0 0 20px ${rgba(c.accent, 0.35)};` : ''} }
.mode-title { font-size: 14pt; font-weight: 900; color: ${c.fg}; }
.mode-card:checked .mode-title { color: ${c.accent}; }
.user-card:hover { background: ${rgba(c.accent, 0.05)}; }
.avatar { border-radius: 99px; background-image: ${L.gradSoft}; color: ${c.accent}; box-shadow: 0 0 0 2px ${rgba(c.accent, 0.6)}${glow ? `, 0 0 14px ${rgba(c.accent, 0.45)}` : ''}; }
.msg { padding: 11px 18px; font-weight: 700; }
.msg.ok { background-image: linear-gradient(90deg, ${rgba(c.ok, 0.3)}, ${rgba(c.ok, 0.08)}); color: ${c.fg}; border-top: 1px solid ${rgba(c.ok, 0.6)}; }
.msg.error { background-image: linear-gradient(90deg, ${rgba(c.danger, 0.35)}, ${rgba(c.danger, 0.08)}); color: ${c.fg}; border-top: 1px solid ${rgba(c.danger, 0.7)}; }
.error-text { color: ${c.danger}; }
`;
}
