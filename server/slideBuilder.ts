export interface Slide {
  title: string;
  subtitle?: string | null;
  layout: string;
  content: string | { left: string; right: string };
  notes?: string | null;
}

const TAB_COLORS = ["#c7b8ea", "#98d4bb", "#f4b8c5", "#a8d8ea", "#ffe6a7"];

function esc(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderBold(text: string): string {
  return esc(text).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

function parseBullets(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && l !== "---")
    .map((l) => l.replace(/^[-*•]\s+/, "").replace(/^\d+\.\s+/, ""));
}

function tabStrip(): string {
  return `<div class="tab-strip">${TAB_COLORS.map((c) => `<div style="background:${c}"></div>`).join("")}</div>`;
}

function slideNum(i: number, total: number): string {
  return `<span class="slide-num">${String(i + 1).padStart(2, "0")} / ${total}</span>`;
}

function titleSlide(slide: Slide): string {
  return `<section class="slide slide-title">
  <div class="title-shell">
    <div class="accent-bar"></div>
    <h1>${esc(slide.title)}</h1>
    ${slide.subtitle ? `<p class="title-sub">${esc(slide.subtitle)}</p>` : ""}
  </div>
</section>`;
}

function quoteSlide(slide: Slide, i: number, total: number): string {
  const text = typeof slide.content === "string" ? slide.content : "";
  return `<section class="slide">
  <div class="slide-shell">
    <div class="slide-card slide-card--quote">
      <div class="slide-body">
        ${slideNum(i, total)}
        <div class="quote-mark">&ldquo;</div>
        <p class="quote-text">${esc(text.replace(/^[""""]|[""""]$/g, ""))}</p>
        ${slide.subtitle ? `<p class="quote-attr">&mdash; ${esc(slide.subtitle)}</p>` : ""}
      </div>
      ${tabStrip()}
    </div>
  </div>
</section>`;
}

function bulletsSlide(slide: Slide, i: number, total: number): string {
  const text = typeof slide.content === "string" ? slide.content : "";
  const items = parseBullets(text);
  return `<section class="slide">
  <div class="slide-shell">
    <div class="slide-card">
      <div class="slide-body">
        ${slideNum(i, total)}
        <h2>${esc(slide.title)}</h2>
        ${slide.subtitle ? `<p class="slide-sub">${esc(slide.subtitle)}</p>` : ""}
        <ul class="bullet-list">
          ${items.map((b) => `<li>${renderBold(b)}</li>`).join("\n          ")}
        </ul>
      </div>
      ${tabStrip()}
    </div>
  </div>
</section>`;
}

function twoColSlide(slide: Slide, i: number, total: number): string {
  const left = typeof slide.content === "object" && "left" in slide.content ? slide.content.left : "";
  const right = typeof slide.content === "object" && "right" in slide.content ? slide.content.right : "";
  const leftItems = parseBullets(left);
  const rightItems = parseBullets(right);
  return `<section class="slide">
  <div class="slide-shell">
    <div class="slide-card">
      <div class="slide-body">
        ${slideNum(i, total)}
        <h2>${esc(slide.title)}</h2>
        ${slide.subtitle ? `<p class="slide-sub">${esc(slide.subtitle)}</p>` : ""}
        <div class="two-col">
          <ul class="bullet-list">${leftItems.map((b) => `<li>${renderBold(b)}</li>`).join("")}</ul>
          <ul class="bullet-list two-col-right">${rightItems.map((b) => `<li>${renderBold(b)}</li>`).join("")}</ul>
        </div>
      </div>
      ${tabStrip()}
    </div>
  </div>
</section>`;
}

function renderSlide(slide: Slide, i: number, total: number): string {
  if (i === 0 || slide.layout === "title") return titleSlide(slide);
  if (slide.layout === "quote") return quoteSlide(slide, i, total);
  if (slide.layout === "two-column") return twoColSlide(slide, i, total);
  return bulletsSlide(slide, i, total); // bullets default
}

export function buildNotebookHtml(slides: Slide[], sessionTitle?: string): string {
  const total = slides.length;
  const slideHtml = slides.map((s, i) => renderSlide(s, i, total)).join("\n");
  const dots = slides.map((_, i) => `<button class="dot" data-i="${i}" aria-label="Slide ${i + 1}"></button>`).join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<title>${esc(sessionTitle ?? "Presentation")}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"/>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin/>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,wght@0,400;0,700;1,400&family=DM+Sans:wght@400;500;600&display=swap"/>
<style>
/* ── Reset ─────────────────────────────────────────── */
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}

/* ── Scroll snap — body scrolls, slides never do ─── */
html{height:100%}
body{height:100%;overflow-y:scroll;overflow-x:hidden;scroll-snap-type:y mandatory;scroll-behavior:smooth}

/* ── Slide = exactly one viewport, zero internal scroll */
.slide{
  width:100vw;
  height:100vh;
  height:100dvh;
  scroll-snap-align:start;
  scroll-snap-stop:always;
  overflow:hidden;
  position:relative;
  flex-shrink:0;
}

/* ── Dark shell fills slide ─────────────────────── */
.slide-shell{
  position:absolute;inset:0;
  background:#2d2d2d;
  display:flex;align-items:center;justify-content:center;
}

/* ── Cream card ─────────────────────────────────── */
.slide-card{
  width:min(92vw,1100px);
  height:min(88vh,88dvh);
  background:#f8f6f1;
  border-radius:14px;
  box-shadow:0 16px 56px rgba(0,0,0,0.45);
  display:flex;
  flex-direction:row;
  overflow:hidden;        /* card clips content — no scroll */
}

/* ── Content area ────────────────────────────────── */
.slide-body{
  flex:1;
  min-width:0;
  display:flex;
  flex-direction:column;
  justify-content:center;
  padding:clamp(1.6rem,3.5vw,3rem) clamp(1.6rem,3.5vw,3rem);
  gap:clamp(0.55rem,1.1vh,1rem);
  overflow:hidden;        /* never scroll */
}

/* ── Tab strip ───────────────────────────────────── */
.tab-strip{
  width:clamp(26px,3vw,42px);
  flex-shrink:0;
  display:flex;
  flex-direction:column;
}
.tab-strip div{flex:1}

/* ── Typography ─────────────────────────────────── */
.slide-num{
  font-family:'DM Sans',sans-serif;
  font-size:clamp(0.55rem,0.85vw,0.72rem);
  color:#c0bcb5;
  letter-spacing:0.1em;
  font-weight:500;
}
.slide-body h2{
  font-family:'Bodoni Moda',Georgia,serif;
  font-weight:700;
  font-size:clamp(1.15rem,2.6vw,1.9rem);
  line-height:1.18;
  color:#1a1a1a;
}
.slide-sub{
  font-family:'DM Sans',sans-serif;
  font-size:clamp(0.68rem,1.1vw,0.88rem);
  color:#888;
  line-height:1.4;
}
.bullet-list{
  list-style:none;
  display:flex;
  flex-direction:column;
  gap:clamp(0.38rem,0.8vh,0.75rem);
}
.bullet-list li{
  font-family:'DM Sans',sans-serif;
  font-size:clamp(0.7rem,1.2vw,0.94rem);
  color:#333;
  line-height:1.5;
  display:flex;
  align-items:flex-start;
  gap:0.55em;
}
.bullet-list li::before{
  content:"—";
  color:#c7b8ea;
  flex-shrink:0;
  font-weight:700;
  margin-top:0.02em;
}
.bullet-list li strong{font-weight:600;color:#574879}

/* ── Two-column ─────────────────────────────────── */
.two-col{
  display:grid;
  grid-template-columns:1fr 1fr;
  gap:0;
  overflow:hidden;
  flex:1;
  min-height:0;
}
.two-col .bullet-list{
  padding-right:clamp(0.8rem,1.5vw,1.2rem);
  border-right:1px solid #e0ddd5;
}
.two-col-right{
  padding-left:clamp(0.8rem,1.5vw,1.2rem);
  border-right:none !important;
  padding-right:0 !important;
}

/* ── Quote variant ───────────────────────────────── */
.slide-card--quote{background:#f0edf8}
.quote-mark{
  font-family:Georgia,serif;
  font-size:clamp(3.5rem,9vw,7rem);
  line-height:0.75;
  color:#c7b8ea;
  opacity:0.45;
  user-select:none;
}
.quote-text{
  font-family:'Bodoni Moda',serif;
  font-style:italic;
  font-size:clamp(0.9rem,1.9vw,1.35rem);
  line-height:1.7;
  color:#2d2a40;
}
.quote-attr{
  font-family:'DM Sans',sans-serif;
  font-size:clamp(0.62rem,0.9vw,0.78rem);
  color:#a09cb0;
  margin-top:0.2em;
}

/* ── Title slide ─────────────────────────────────── */
.slide-title{
  background:linear-gradient(135deg,#1e1b2e 0%,#2e2844 55%,#2d2d2d 100%);
}
.title-shell{
  position:absolute;inset:0;
  display:flex;flex-direction:column;
  justify-content:center;
  padding:clamp(3rem,8vw,6rem);
  overflow:hidden;
}
.accent-bar{
  width:clamp(40px,5.5vw,68px);
  height:3px;
  background:#c7b8ea;
  border-radius:2px;
  margin-bottom:clamp(1rem,2vh,1.6rem);
  flex-shrink:0;
}
.title-shell h1{
  font-family:'Bodoni Moda',Georgia,serif;
  font-weight:700;
  font-size:clamp(2rem,5.5vw,3.8rem);
  line-height:1.12;
  color:#f8f6f1;
  max-width:20ch;
}
.title-sub{
  margin-top:clamp(0.8rem,1.5vh,1.2rem);
  font-family:'DM Sans',sans-serif;
  font-size:clamp(0.8rem,1.4vw,1rem);
  color:rgba(248,246,241,0.5);
  font-weight:400;
  max-width:52ch;
  line-height:1.55;
}

/* ── Animations (CSS keyframes, zero JS dependency) ─ */
@keyframes fadeUp{
  from{opacity:0;transform:translateY(14px)}
  to{opacity:1;transform:translateY(0)}
}
.slide-body>*{animation:fadeUp 0.5s cubic-bezier(0.16,1,0.3,1) both}
.slide-body>*:nth-child(1){animation-delay:0.04s}
.slide-body>*:nth-child(2){animation-delay:0.12s}
.slide-body>*:nth-child(3){animation-delay:0.20s}
.slide-body>*:nth-child(4){animation-delay:0.28s}
.slide-body>*:nth-child(5){animation-delay:0.35s}
.title-shell>*{animation:fadeUp 0.6s cubic-bezier(0.16,1,0.3,1) both}
.title-shell>*:nth-child(1){animation-delay:0.05s}
.title-shell>*:nth-child(2){animation-delay:0.18s}
.title-shell>*:nth-child(3){animation-delay:0.30s}
@media(prefers-reduced-motion:reduce){.slide-body>*,.title-shell>*{animation:none}}

/* ── Dot nav ─────────────────────────────────────── */
.dot-nav{
  position:fixed;right:1.1rem;top:50%;
  transform:translateY(-50%);
  display:flex;flex-direction:column;gap:7px;
  z-index:200;
}
.dot{
  width:7px;height:7px;border-radius:50%;border:none;
  background:rgba(255,255,255,0.22);
  cursor:pointer;padding:0;
  transition:background 0.2s,transform 0.2s,height 0.2s;
}
.dot.active{background:rgba(199,184,234,0.9);transform:scale(1.5)}
</style>
</head>
<body>
${slideHtml}

<nav class="dot-nav" aria-label="Slide navigation">${dots}</nav>

<script>
(function(){
  const slides = Array.from(document.querySelectorAll('.slide'));
  const dots   = Array.from(document.querySelectorAll('.dot'));
  let cur = 0;

  function activate(n) {
    cur = Math.max(0, Math.min(slides.length - 1, n));
    slides[cur].scrollIntoView({ behavior: 'smooth' });
    dots.forEach((d, i) => d.classList.toggle('active', i === cur));
  }

  dots.forEach((d, i) => d.addEventListener('click', () => activate(i)));

  document.addEventListener('keydown', function(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); activate(cur + 1); }
    else if (e.key === 'ArrowUp'  || e.key === 'ArrowLeft')  { e.preventDefault(); activate(cur - 1); }
  });

  // Keep cur in sync when user manually scrolls
  const obs = new IntersectionObserver(function(entries) {
    entries.forEach(function(e) {
      if (e.isIntersecting) {
        var i = slides.indexOf(e.target);
        cur = i;
        dots.forEach(function(d, j) { d.classList.toggle('active', j === i); });
      }
    });
  }, { threshold: 0.6 });
  slides.forEach(function(s) { obs.observe(s); });

  activate(0);
})();
</script>
</body>
</html>`;
}
