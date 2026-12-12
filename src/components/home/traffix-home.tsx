"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { HERO_SLIDES_HTML } from "@/app/traffix-hero-slides";
import "@/app/traffix-home.css";

// Home page built from the TRAFFIX design (index (4).html). All styling is
// in traffix-home.css, scoped under `.tx`. Text comes from t.tx so the
// EN / বাংলা switch still works.

const css = (v: Record<string, string | number>) => v as CSSProperties;

const SLIDE_MS = 7000;
const SCENE_COLORS = ["#FF5A5F", "#F5A524", "#19B36B"];

const TILES: { ic: string; name: string; bn: string; sev: "minor" | "moderate" | "severe" }[] = [
  { ic: "🅿️", name: "Illegal Parking", bn: "অবৈধ পার্কিং", sev: "minor" },
  { ic: "↩️", name: "Wrong-Side Driving", bn: "ভুল পাশে গাড়ি চালানো", sev: "severe" },
  { ic: "🚦", name: "Signal Violation", bn: "সিগন্যাল অমান্য", sev: "moderate" },
  { ic: "⚠️", name: "Reckless Driving", bn: "বেপরোয়া গাড়ি চালানো", sev: "severe" },
  { ic: "🪖", name: "No Helmet", bn: "হেলমেট ছাড়া", sev: "moderate" },
  { ic: "📦", name: "Overloading", bn: "ওভারলোডিং", sev: "moderate" },
  { ic: "🚌", name: "Bus Stoppage", bn: "অবৈধ স্থানে বাস থামানো", sev: "moderate" },
  { ic: "📄", name: "Fake / Expired Papers", bn: "ভুয়া/মেয়াদোত্তীর্ণ নিবন্ধন", sev: "moderate" },
  { ic: "🔧", name: "Illegal Modification", bn: "অননুমোদিত পরিবর্তন", sev: "minor" },
  { ic: "➕", name: "Other", bn: "অন্যান্য লঙ্ঘন", sev: "minor" },
];
const TILE_IMG: { src: string; pos: string }[] = [{"src":"/photos/parking.jpg","pos":"center 55%"},{"src":"/photos/wrong-side.jpg","pos":"center 40%"},{"src":"/photos/signal.jpg","pos":"center 30%"},{"src":"/photos/reckless.jpg","pos":"center 60%"},{"src":"/photos/helmet.jpg","pos":"center 25%"},{"src":"/photos/overloading.jpg","pos":"center 55%"},{"src":"/photos/bus-stop.jpg","pos":"center 55%"},{"src":"/photos/papers.jpg","pos":"center 30%"},{"src":"/photos/modification.jpg","pos":"center 60%"},{"src":"/photos/other.jpg","pos":"center 70%"}];
const STEP_IMG = ["/photos/step-see.jpg", "/photos/step-evidence.jpg", "/photos/step-location.jpg", "/photos/step-track.jpg"];
const CREDITS: [string, string, string][] = [
  ["Parking tile", "Savar Bus Stand, by আদিব এহসান", "CC BY-SA 3.0"],
  ["Wrong-side tile", "Dhaka traffic, by ~Pyb", "CC BY 2.0"],
  ["Signal tile", "Traffic light at Dhaka, by Aashaa", "CC BY-SA 3.0"],
  ["Reckless tile", "Microbus on expressway, by Mahidul Islam Nakib", "Pexels License"],
  ["Helmet tile and Evidence step", "BRTA mobile court, Press Information Dept.", "Public domain"],
  ["Overloading tile", "TATA 1613 truck, by Shadman Samee", "CC BY-SA 2.0"],
  ["Bus stoppage tile", "Bus at a stand, by Saad Bin Hasan", "Pexels License"],
  ["Papers tile", "BRTA mobile court, Press Information Dept.", "Public domain"],
  ["Modification tile", "CNG auto rickshaw, by Justin Brockie", "CC BY 2.0"],
  ["Other tile and Location step", "Road beside InterContinental Dhaka, by Aashaa", "CC BY-SA 4.0"],
  ["Report step", "CNG Jam, by এম আবু সাঈদ", "CC BY-SA 4.0"],
  ["Track step", "Traffic Police, Bangladesh, by Shadman Samee", "CC BY-SA 2.0"],
];
const TILE_DELAY = [0, 1, 2, 3, 4, 1, 2, 3, 4, 5];

function Mark({ size, footer }: { size: number; footer?: boolean }) {
  const base = footer ? "#1A222D" : "#0F141B";
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label="TRAFFIX mark">
      <rect x="4" y="4" width="92" height="92" rx="22" fill={base} stroke={footer ? "#2B3644" : undefined} strokeWidth={footer ? 1.5 : undefined} />
      <line x1="27" y1="27" x2="73" y2="73" stroke="#FFFFFF" strokeWidth="13" strokeLinecap="round" />
      <line x1="38" y1="62" x2="62" y2="38" stroke={base} strokeWidth="22" />
      <line x1="27" y1="73" x2="42" y2="58" stroke="#FF5A5F" strokeWidth="13" strokeLinecap="round" />
      <line x1="73" y1="27" x2="58" y2="42" stroke="#19B36B" strokeWidth="13" strokeLinecap="round" />
      <line x1="42" y1="58" x2="58" y2="42" stroke="#F5A524" strokeWidth="13" />
    </svg>
  );
}

function Wordmark({ size, color }: { size: number; color: string }) {
  return (
    <span style={{ fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: size, lineHeight: 1, letterSpacing: "-.025em", color }}>
      TRAFFIX
    </span>
  );
}

// Counts up when scrolled into view (same behaviour as the design).
function CountUp({ pre, num, suf }: { pre: string; num: number; suf: string }) {
  const ref = useRef<HTMLElement>(null);
  const [val, setVal] = useState(num);
  useEffect(() => {
    setVal(num);
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let done = false;
    let raf = 0;
    const io = new IntersectionObserver(
      (es) => {
        if (!es[0].isIntersecting || done) return;
        done = true;
        const t0 = performance.now();
        const tick = (t: number) => {
          const p = Math.min((t - t0) / 1400, 1);
          setVal(Math.round(num * (1 - Math.pow(1 - p, 3))));
          if (p < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [num]);
  return (
    <b ref={ref}>
      {pre}
      {val}
      {suf}
    </b>
  );
}

export function TraffixHome() {
  const { t, lang, setLang } = useLanguage();
  const x = t.tx;
  const rootRef = useRef<HTMLDivElement>(null);
  const slidesRef = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const [tick, setTick] = useState(0); // restarts the progress bar even when the same scene is clicked
  const [scrolled, setScrolled] = useState(false);

  const goTo = useCallback((i: number) => {
    setCur((i + 3) % 3);
    setTick((n) => n + 1);
  }, []);

  // Hero scenes: auto-advance every 7s, pause while the tab is hidden.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      timer = setTimeout(() => goTo(cur + 1), SLIDE_MS);
    };
    const onVis = () => {
      if (document.hidden) clearTimeout(timer);
      else {
        clearTimeout(timer);
        arm();
      }
    };
    arm();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [cur, tick, goTo]);

  useEffect(() => {
    slidesRef.current?.querySelectorAll(".slide").forEach((s, k) => s.classList.toggle("on", k === cur));
  }, [cur]);

  // Scroll-reveal.
  useEffect(() => {
    const els = rootRef.current?.querySelectorAll(".rv");
    if (!els) return;
    if (!("IntersectionObserver" in window)) {
      els.forEach((e) => e.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.18, rootMargin: "0px 0px -40px 0px" }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  // Header shadow once scrolled.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const pill = (l: "en" | "bn", label: string) => (
    <span
      role="button"
      tabIndex={0}
      aria-pressed={lang === l}
      className={lang === l ? "on" : undefined}
      style={{ cursor: "pointer" }}
      onClick={() => setLang(l)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setLang(l)}
    >
      {label}
    </span>
  );

  return (
    <div className="tx js" ref={rootRef} style={css({ "--dur": `${SLIDE_MS / 1000}s` })}>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;600;700&family=Space+Grotesk:wght@600;700&display=swap"
      />
      <a className="skip" href="#main">{x.skip}</a>

      <header className={scrolled ? "sc" : undefined}>
        <div className="wrap bar">
          <Link className="logo" href="/" aria-label={x.brandAria}>
            <Mark size={40} />
            <Wordmark size={24} color="#0F141B" />
          </Link>
          <nav aria-label={x.navAria}>
            <Link href="/report">{x.nav.report}</Link>
            <Link href="/track">{x.nav.track}</Link>
            <Link href="/map">{x.nav.map}</Link>
            <Link href="/insights">{x.nav.insights}</Link>
            <Link href="/education">{x.nav.education}</Link>
          </nav>
          <div className="right">
            <div className="lang" aria-label="Language">
              {pill("en", "EN")}
              {pill("bn", "বাংলা")}
            </div>
            <Link className="btn red sm" href="/report">{x.reportNow}</Link>
          </div>
        </div>
      </header>

      <main id="main">
        <section className="hero" style={{ padding: 0 }}>
          <div ref={slidesRef} style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: HERO_SLIDES_HTML }} />
          <span className="blob b1" />
          <span className="blob b2" />
          <span className="blob b3" />
          <span className="scrollhint" aria-hidden="true" />
          <div className="wrap">
            <div>
              <div className="pill"><i />{x.pill}</div>
              <h1>
                {x.h1a}
                <br />
                <em>{x.h1b}</em>
                <br />
                {x.h1c}
              </h1>
              <div className="bn">{x.heroBn}</div>
              <p className="lead">{x.lead}</p>
              <div className="cta">
                <Link className="btn red" href="/report">{x.ctaReport} <span className="ar">→</span></Link>
                <Link className="btn wh" href="/track">{x.ctaTrack}</Link>
              </div>
              <div className="trust">
                {x.trust.map((s) => (
                  <span key={s}>{s}</span>
                ))}
              </div>
            </div>
            <div className="phonewrap">
              <div className="phone" role="img" aria-label={x.phoneAria}>
                <div className="ph-top">
                  <Mark size={26} />
                  <Wordmark size={17} color="#0F141B" />
                </div>
                <div className="ph-body">
                  <div className="ph-h">{x.phoneTitle}</div>
                  <div className="chips">
                    {["🚌", "🅿️", "🚦", "⚠️"].map((e, k) => (
                      <span key={k} style={css({ "--k": k })}>{e} {x.chips[k]}</span>
                    ))}
                  </div>
                  <div className="photo">
                    <div style={css({ "--k": 0 })}>📷<b style={css({ "--k": 0 })}>✓</b></div>
                    <div style={css({ "--k": 1 })}>🎥<b style={css({ "--k": 1 })}>✓</b></div>
                    <div style={css({ "--k": 2 })}>＋</div>
                  </div>
                  <div className="map"><span className="ring" /><span className="ring r2" /><span className="pin" /></div>
                  <div className="gps"><span className="g1">📍 {x.gps1}</span><span className="g2">📍 {x.gps2}</span></div>
                  <div className="ph-btn"><span className="bt1">{x.submit}</span><span className="bt2">✓ {x.submitted}</span></div>
                </div>
              </div>
              <div className="float f1"><span style={{ fontSize: 22 }}>✅</span><div>{x.float1}<small>TDB-2026-483920</small></div></div>
              <div className="float f2"><span className="st">{x.float2}</span></div>
            </div>
          </div>
          <div className="ctrl">
            <div className="ctrl-in" role="tablist" aria-label={x.scenesAria}>
              {x.scenes.map((name, k) => (
                <button
                  key={k}
                  type="button"
                  className={`tab${cur === k ? " on" : ""}`}
                  role="tab"
                  aria-selected={cur === k}
                  style={css({ "--c": SCENE_COLORS[k] })}
                  onClick={() => goTo(k)}
                >
                  <small>0{k + 1}</small>
                  <b>{name}</b>
                  <span className="pb"><i key={cur === k ? `on-${tick}` : "off"} /></span>
                </button>
              ))}
            </div>
          </div>
        </section>

        <div className="stats">
          <div className="wrap">
            <div className="box rv">
              {x.stats.map((s) => (
                <div key={s.label}>
                  <CountUp pre={s.pre} num={s.num} suf={s.suf} />
                  <span>{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <section id="report">
          <div className="wrap">
            <div className="k rv">{x.catK}</div>
            <h2>{x.catH2a}<br />{x.catH2b}</h2>
            <p className="sub">{x.catSub}</p>
            <div className="tiles">
              {TILES.map((c, i) => (
                <Link key={c.name} className="tile rv" style={css({ "--i": TILE_DELAY[i], "--img": `url(${TILE_IMG[i].src})`, "--pos": TILE_IMG[i].pos })} href="/report">
                  <span className="ic">{c.ic}</span>
                  <b>{c.name}</b>
                  <em>{c.bn}</em>
                  <span className={`sev ${c.sev}`}>{x.sev[c.sev]}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section>
          <div className="wrap">
            <div className="k">{x.howK}</div>
            <h2>{x.howH2}</h2>
            <p className="sub">{x.howSub}</p>
            <div className="steps rv">
              {x.steps.map((s, i) => (
                <div className="step" key={s.title} style={css({ "--i": i, "--img": `url(${STEP_IMG[i]})` })}>
                  <span className="shade" aria-hidden="true" />
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="wrap">
          <div className="block" id="track">
            <div className="txt rv l">
              <div className="k">{x.trackK}</div>
              <h3>{x.trackH3}</h3>
              <p>{x.trackP}</p>
              <ul className="pts">{x.trackPts.map((p) => <li key={p}>{p}</li>)}</ul>
              <Link className="btn dark" href="/track">{x.trackCta}</Link>
            </div>
            <div className="rv r vis v2">
              <div className="card">
                <div className="cap">{x.reportCode}</div>
                <div className="code">TDB-2026-483920</div>
                <span className="st" style={{ background: "#FDEFD2", color: "#7A4900" }}>{x.underReview}</span>
                <ul className="tl">
                  {x.tl.map((r, i) => (
                    <li key={r.t} className={i === 0 ? "d" : i === 1 ? "n" : undefined} style={css({ "--i": i })}>
                      <i />
                      <div><b>{r.t}</b><small>{r.s}</small></div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="block rev" id="map">
            <div className="txt rv l">
              <div className="k">{x.mapK}</div>
              <h3>{x.mapH3}</h3>
              <p>{x.mapP}</p>
              <ul className="pts" id="insights">{x.mapPts.map((p) => <li key={p}>{p}</li>)}</ul>
              <Link className="btn dark" href="/map">{x.mapCta}</Link>
            </div>
            <div className="rv r vis v3">
              <div className="bigmap">
                <i style={css({ "--i": 0, "--s": "90px", "--c": "#C0262B", "--x": "60px", "--y": "70px" })} />
                <i style={css({ "--i": 1, "--s": "60px", "--c": "#F5A524", "--x": "230px", "--y": "160px" })} />
                <i style={css({ "--i": 2, "--s": "44px", "--c": "#0B7A4B", "--x": "130px", "--y": "230px" })} />
                <i style={css({ "--i": 3, "--s": "70px", "--c": "#C0262B", "--x": "280px", "--y": "40px" })} />
              </div>
            </div>
          </div>

          <div className="block" id="learn">
            <div className="txt rv l">
              <div className="k">{x.learnK}</div>
              <h3>{x.learnH3}</h3>
              <p>{x.learnP}</p>
              <ul className="pts">{x.learnPts.map((p) => <li key={p}>{p}</li>)}</ul>
              <Link className="btn dark" href="/education">{x.learnCta}</Link>
            </div>
            <div className="rv r vis v1">
              <div className="card">
                <div className="cap">{x.didYouKnow}</div>
                <div className="code" style={{ fontSize: 22, lineHeight: 1.2, marginTop: 10 }}>{x.fact}</div>
                <div className="hot">
                  {["🚌", "🚦", "🪖"].map((e, k) => <span key={k}>{e} {x.hot[k]}</span>)}
                </div>
              </div>
            </div>
          </div>
        </div>

        <section>
          <div className="wrap">
            <div className="anon rv">
              <div>
                <div className="k" style={{ color: "var(--redb)" }}>{x.anonK}</div>
                <h2>{x.anonH2}</h2>
                <p>{x.anonP}</p>
                <Link className="btn red" href="/report">{x.anonCta}</Link>
              </div>
              <div className="nolist">
                {x.noList.map((n, i) => (
                  <div key={n} style={css({ "--i": i })}>{n}<span>{x.required}</span> <b>{x.notAsked}</b></div>
                ))}
              </div>
            </div>
            <div className="acct rv">
              <div>
                <h3>{x.acctH3}</h3>
                <p>{x.acctP}</p>
              </div>
              <Link className="btn line" href="/register">{x.acctCta}</Link>
            </div>
          </div>
        </section>

        <section>
          <div className="wrap">
            <div className="final rv">
              <h2>{x.finalH2}</h2>
              <p>{x.finalP}</p>
              <Link className="btn wh" href="/report">{x.finalCta} →</Link>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <div className="fg">
            <div>
              <div className="logo" style={{ marginBottom: 14 }}>
                <Mark size={40} footer />
                <Wordmark size={24} color="#fff" />
              </div>
              <div style={{ marginBottom: 12 }}>
                <span style={{ fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: 16, display: "inline-flex", gap: 6 }}>
                  <span style={{ color: "#FF5A5F" }}>{x.footTag[0]}</span>
                  <span style={{ color: "#F5A524" }}>{x.footTag[1]}</span>
                  <span style={{ color: "#19B36B" }}>{x.footTag[2]}</span>
                </span>
              </div>
              {x.footAbout}
              <p style={{ marginTop: 14 }}>
                {x.footPrivacy}{" "}
                <span style={{ textDecoration: "underline" }}>{x.footPrivacyLink}</span>
              </p>
            </div>
            <div>
              <h4>{x.platform}</h4>
              <Link href="/report">{t.nav.report}</Link>
              <Link href="/track">{t.nav.track}</Link>
              <Link href="/map">{t.nav.map}</Link>
              <Link href="/insights">{t.nav.insights}</Link>
              <Link href="/education">{t.nav.education}</Link>
              <Link href="/dashboard">{x.citizenDashboard}</Link>
            </div>
            <div>
              <h4>{x.account}</h4>
              <Link href="/login">{x.signIn}</Link>
              <Link href="/register">{x.createAccount}</Link>
            </div>
          </div>
          <div className="legal">{x.legal}</div>
          <details className="credits">
            <summary>Photo credits</summary>
            <ul>
              {CREDITS.map(([where, what, lic]) => (
                <li key={where}><b>{where}:</b> {what} ({lic})</li>
              ))}
            </ul>
          </details>
        </div>
      </footer>
    </div>
  );
}
