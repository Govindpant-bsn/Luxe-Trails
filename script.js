/* ============================================================
   LUXE TRAILS — behaviour
   Vanilla JS, no dependencies. One rAF-batched scroll loop,
   IntersectionObserver for everything that can be observed,
   pointer effects only on fine pointers, and nothing animated
   when the visitor asks for reduced motion.
   ============================================================ */
(function () {
  "use strict";

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* ---------- scroll lock (mobile menu + video lightbox) ---------- */
  var lockedY = 0, lockCount = 0;
  function lockScroll() {
    if (lockCount === 0) {
      lockedY = window.scrollY;
      document.body.style.top = -lockedY + "px";
      document.body.classList.add("scroll-locked");
    }
    lockCount++;
  }
  function unlockScroll() {
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      document.body.classList.remove("scroll-locked");
      document.body.style.top = "";
      window.scrollTo(0, lockedY);
    }
  }

  /* ---------- cached layout (re-measured on resize / load) ---------- */
  var navbar = $("#navbar"), progress = $("#scrollProgress"), floatCta = $("#floatCta");
  var hero = $(".hero"), seal = $("#seal"), bookingEl = $("#booking");
  var alt = $("#altimeter"), altMarker = $("#altMarker"), altRead = $("#altRead");
  var altLinks = $$("#altTicks a");
  var sections = altLinks.map(function (a) { return $(a.getAttribute("href")); });
  var parallaxEls = $$("[data-speed]");
  var routeGrid = $("#destGrid"), routeDraw = $("#routeDraw");
  var heroH = 600, docMax = 1, sectionTops = [], vh = window.innerHeight, speedScale = 1;
  var menuOpen = false, altVisible = false;

  function measure() {
    vh = window.innerHeight;
    speedScale = window.innerWidth < 900 ? 0.5 : 1;
    var doc = document.documentElement;
    docMax = Math.max(1, doc.scrollHeight - doc.clientHeight);
    heroH = hero ? hero.offsetHeight : 600;
    altVisible = !!alt && getComputedStyle(alt).display !== "none";
    var y = window.scrollY;
    sectionTops = sections.map(function (s) { return s ? s.getBoundingClientRect().top + y : 0; });
    // place each altimeter tick at the section's true scroll position
    altLinks.forEach(function (a, i) {
      var t = Math.min(100, (sectionTops[i] / docMax) * 100);
      a.parentNode.style.setProperty("--t", t + "%");
    });
  }

  /* ---------- the scroll loop ---------- */
  var lastY = window.scrollY, ticking = false, lastActive = -1;
  var inView = new Set();
  var pxObserver = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { e.isIntersecting ? inView.add(e.target) : inView.delete(e.target); });
  }, { rootMargin: "20% 0px 20% 0px" }) : null;
  parallaxEls.forEach(function (el) {
    var host = el.parentElement;
    el._host = host;
    if (pxObserver) pxObserver.observe(host);
    else inView.add(host);
  });

  function update() {
    ticking = false;
    var y = window.scrollY;
    var p = Math.min(1, Math.max(0, y / docMax));

    progress.style.transform = "scaleX(" + p + ")";

    navbar.classList.toggle("scrolled", y > 40);
    navbar.classList.toggle("hide-nav", y > lastY && y > 220 && !menuOpen);
    navbar.classList.toggle("on-dark", y < heroH - 80 || menuOpen);
    lastY = y;

    if (bookingEl) {
      var bt = bookingEl.getBoundingClientRect().top;
      floatCta.classList.toggle("show", y > 700 && bt > vh);
    }

    if (!reduceMotion) {
      if (y < heroH) {
        hero.style.setProperty("--sy", y);
        seal.style.setProperty("--rot", (y * 0.2).toFixed(1));
      }
      parallaxEls.forEach(function (el) {
        if (!inView.has(el._host)) return;
        var r = el._host.getBoundingClientRect();
        var off = (r.top + r.height / 2 - vh / 2) * parseFloat(el.getAttribute("data-speed")) * speedScale;
        el.style.setProperty("--py", off.toFixed(1));
      });
    }

    // the route draws itself as the destinations scroll through
    if (routeGrid && routeDraw) {
      var rr = routeGrid.getBoundingClientRect();
      var d = (vh * 0.72 - rr.top) / (rr.height * 0.86);
      routeGrid.style.setProperty("--draw", Math.min(1, Math.max(0, d)).toFixed(3));
    }

    // altimeter
    if (altVisible) {
      altMarker.style.setProperty("--y", (p * 100).toFixed(2) + "%");
      var active = 0;
      for (var i = 0; i < sectionTops.length; i++) { if (sectionTops[i] <= y + vh * 0.4) active = i; }
      altRead.textContent = Math.round(p * 4808).toLocaleString("en-US") + " m";
      if (active !== lastActive) {
        altLinks.forEach(function (a, i) { a.classList.toggle("is-active", i === active); });
        lastActive = active;
      }
    }
  }
  function requestUpdate() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }

  measure();
  update();
  window.addEventListener("scroll", requestUpdate, { passive: true });
  var resizeTimer;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { measure(); requestUpdate(); }, 120);
  });
  window.addEventListener("load", function () { measure(); requestUpdate(); });
  if ("ResizeObserver" in window) new ResizeObserver(function () { measure(); requestUpdate(); }).observe(document.body);

  /* ---------- mobile menu ---------- */
  var navToggle = $("#navToggle"), mobileMenu = $("#mobileMenu");
  function setMenu(open) {
    menuOpen = open;
    mobileMenu.classList.toggle("open", open);
    navToggle.classList.toggle("open", open);
    navToggle.setAttribute("aria-expanded", String(open));
    open ? lockScroll() : unlockScroll();
    requestUpdate();
  }
  navToggle.addEventListener("click", function () { setMenu(!menuOpen); });
  $$("a", mobileMenu).forEach(function (a) { a.addEventListener("click", function () { if (menuOpen) setMenu(false); }); });

  /* ---------- reveal on enter (fades + image wipes) ---------- */
  var revealEls = $$("[data-reveal]");
  if ("IntersectionObserver" in window && !reduceMotion) {
    var hostMap = new Map();
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        (hostMap.get(e.target) || [e.target]).forEach(function (el) { el.classList.add("is-in"); });
        rio.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    revealEls.forEach(function (el) {
      if (el.getAttribute("data-reveal") === "wipe") {
        // a fully clipped element reports as not intersecting, so watch its parent instead
        var host = el.parentElement;
        if (!hostMap.has(host)) { hostMap.set(host, []); rio.observe(host); }
        hostMap.get(host).push(el);
      } else { rio.observe(el); }
    });
  } else {
    revealEls.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ---------- counters ---------- */
  var counters = $$(".num[data-count]");
  function runCount(el) {
    var target = parseFloat(el.getAttribute("data-count")), n = $(".n", el), t0 = null;
    function step(ts) {
      if (!t0) t0 = ts;
      var k = Math.min((ts - t0) / 1500, 1);
      n.textContent = Math.round((1 - Math.pow(1 - k, 3)) * target);
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  if ("IntersectionObserver" in window && !reduceMotion) {
    counters.forEach(function (el) { $(".n", el).textContent = "0"; });
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { runCount(e.target); cio.unobserve(e.target); } });
    }, { threshold: 0.6 });
    counters.forEach(function (el) { cio.observe(el); });
  }

  /* ---------- hero depth (pointer) ---------- */
  if (finePointer && !reduceMotion && hero) {
    var hx = 0, hy = 0, hTick = false;
    hero.addEventListener("pointermove", function (e) {
      var r = hero.getBoundingClientRect();
      hx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      hy = ((e.clientY - r.top) / r.height - 0.5) * 2;
      if (!hTick) {
        hTick = true;
        requestAnimationFrame(function () {
          hero.style.setProperty("--mx", hx.toFixed(3));
          hero.style.setProperty("--my", hy.toFixed(3));
          hTick = false;
        });
      }
    });
    hero.addEventListener("pointerleave", function () { hero.style.setProperty("--mx", 0); hero.style.setProperty("--my", 0); });
  }

  /* ---------- tilt (cards + featured tier) ---------- */
  if (finePointer && !reduceMotion) {
    $$("[data-tilt]").forEach(function (card) {
      var max = card.classList.contains("tier") ? 4 : 7, ev = null, busy = false;
      card.addEventListener("pointerenter", function () { card.classList.add("is-tilting"); });
      card.addEventListener("pointermove", function (e) {
        ev = e;
        if (busy) return;
        busy = true;
        requestAnimationFrame(function () {
          busy = false;
          var r = card.getBoundingClientRect();
          var px = (ev.clientX - r.left) / r.width - 0.5, py = (ev.clientY - r.top) / r.height - 0.5;
          card.style.setProperty("--ry", (px * max * 2).toFixed(2));
          card.style.setProperty("--rx", (-py * max * 2).toFixed(2));
        });
      });
      card.addEventListener("pointerleave", function () {
        card.classList.remove("is-tilting");
        card.style.setProperty("--rx", 0);
        card.style.setProperty("--ry", 0);
      });
    });
  }

  /* ---------- collections: tabs + 3D plates ---------- */
  var expSection = $(".exp"), tabs = $$(".exp-tab"), plates = $$(".plate");
  var expTitle = $("#expTagTitle"), expMeta = $("#expTagMeta"), cur = 0, n = tabs.length;

  function loadPlate(i) {
    var img = $("img", plates[i % n]);
    if (img && img.getAttribute("data-srcset") && !img.getAttribute("srcset")) {
      var ss = img.getAttribute("data-srcset");
      img.setAttribute("srcset", ss);
      img.setAttribute("src", ss.split(" ")[0]);
    }
  }
  function layoutPlates() {
    plates.forEach(function (p, i) {
      var d = (((i - cur) % n) + n + 2) % n - 2, a = Math.abs(d);
      p.style.setProperty("--d", d);
      p.style.setProperty("--a", a);
      p.classList.toggle("is-front", d === 0);
      p.classList.toggle("is-far", d < 0);
      p.setAttribute("aria-hidden", d === 0 ? "false" : "true");
    });
  }
  function setTab(i, focus) {
    cur = (i + n) % n;
    tabs.forEach(function (t, k) {
      var on = k === cur;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    loadPlate(cur); loadPlate(cur + 1); loadPlate(cur + 2);
    layoutPlates();
    expTitle.textContent = $(".exp-tab-title", tabs[cur]).textContent;
    expMeta.textContent = tabs[cur].getAttribute("data-meta");
    if (focus) tabs[cur].focus();
  }
  if (n) {
    layoutPlates();
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { setTab(i); });
      t.addEventListener("keydown", function (e) {
        var k = e.key, next = null;
        if (k === "ArrowDown" || k === "ArrowRight") next = i + 1;
        else if (k === "ArrowUp" || k === "ArrowLeft") next = i - 1;
        else if (k === "Home") next = 0;
        else if (k === "End") next = n - 1;
        if (next !== null) { e.preventDefault(); setTab(next, true); }
      });
    });
    // autoplay is driven by the active tab's progress bar: when it ends, advance
    $("#expTabs").addEventListener("animationend", function (e) {
      if (e.animationName === "timer") setTab(cur + 1);
    });
    // pause the cycle (and spend nothing) while the section is off-screen
    expSection.classList.add("is-paused");
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          expSection.classList.toggle("is-paused", !e.isIntersecting);
          if (e.isIntersecting) { loadPlate(cur + 1); loadPlate(cur + 2); }
        });
      }, { threshold: 0.35 }).observe(expSection);
    } else { expSection.classList.remove("is-paused"); }
  }

  /* ---------- FAQ ---------- */
  var faqItems = $$(".faq-item");
  faqItems.forEach(function (item) {
    var q = $(".faq-q", item);
    q.addEventListener("click", function () {
      var willOpen = !item.classList.contains("open");
      faqItems.forEach(function (o) {
        o.classList.remove("open");
        $(".faq-q", o).setAttribute("aria-expanded", "false");
      });
      if (willOpen) { item.classList.add("open"); q.setAttribute("aria-expanded", "true"); }
    });
  });

  /* ---------- stories (native scroll-snap + buttons) ---------- */
  var track = $("#storiesTrack"), prev = $("#storyPrev"), next = $("#storyNext");
  function stepSize() {
    var card = $(".story", track);
    var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return card ? card.getBoundingClientRect().width + gap : 400;
  }
  function railState() {
    var max = track.scrollWidth - track.clientWidth - 2;
    prev.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max;
    prev.style.opacity = prev.disabled ? ".35" : "1";
    next.style.opacity = next.disabled ? ".35" : "1";
  }
  if (track) {
    prev.addEventListener("click", function () { track.scrollBy({ left: -stepSize(), behavior: reduceMotion ? "auto" : "smooth" }); });
    next.addEventListener("click", function () { track.scrollBy({ left: stepSize(), behavior: reduceMotion ? "auto" : "smooth" }); });
    track.addEventListener("scroll", function () { requestAnimationFrame(railState); }, { passive: true });
    window.addEventListener("resize", railState);
    railState();
  }

  /* ---------- film lightbox ----------
     The video is only requested when someone presses play. Put the real
     file path in <video data-src="..."> in index.html. */
  var playBtn = $("#filmPlayBtn"), box = $("#videoLightbox"), closeBtn = $("#videoLightboxClose");
  var backdrop = $("#videoLightboxBackdrop"), video = $("#filmVideo"), empty = $("#videoEmpty");
  function openBox() {
    var src = video.getAttribute("data-src");
    box.classList.add("open");
    document.body.classList.add("video-open");
    lockScroll();
    if (src) {
      video.hidden = false; empty.hidden = true;
      if (!video.getAttribute("src")) video.setAttribute("src", src);
      video.currentTime = 0;
      var pr = video.play();
      if (pr && pr.catch) pr.catch(function () { /* autoplay blocked: viewer can press play */ });
    } else {
      video.hidden = true; empty.hidden = false;
    }
    closeBtn.focus();
  }
  function closeBox() {
    box.classList.remove("open");
    document.body.classList.remove("video-open");
    unlockScroll();
    video.pause();
    playBtn.focus();
  }
  if (playBtn) {
    playBtn.addEventListener("click", openBox);
    closeBtn.addEventListener("click", closeBox);
    backdrop.addEventListener("click", closeBox);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && box.classList.contains("open")) closeBox();
    });
  }

  /* ---------- forms (demo-safe: no backend) ---------- */
  $$("form").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      // The hero search hands its destination to the booking form instead of faking a send.
      if (form.classList.contains("ticket")) {
        var d = $("#searchDest", form).value.trim(), target = $("#bfDest");
        if (d && target) target.value = d;
        if (bookingEl) {
          bookingEl.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
          setTimeout(function () { var f = $("#bfName"); if (f) f.focus({ preventScroll: true }); }, reduceMotion ? 0 : 700);
        }
        return;
      }
      var btn = $('button[type="submit"]', form);
      if (!btn) return;
      var original = btn.innerHTML;
      btn.innerHTML = "<span>Sent ✓</span>";
      btn.disabled = true;
      setTimeout(function () { btn.innerHTML = original; btn.disabled = false; form.reset(); }, 2200);
    });
  });

  /* ---------- image fallback: one retry, then a quiet placeholder ---------- */
  $$("img").forEach(function (img) {
    var retried = false;
    img.addEventListener("error", function () {
      if (!retried && img.currentSrc) {
        retried = true;
        var s = img.currentSrc;
        setTimeout(function () { img.removeAttribute("srcset"); img.src = s + (s.indexOf("?") > -1 ? "&" : "?") + "r=1"; }, 600);
        return;
      }
      img.classList.add("img-failed");
    });
  });
})();
