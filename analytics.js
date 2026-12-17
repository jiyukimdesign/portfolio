// Amplitude 분석 (모든 페이지 공용)
// - 페이지 뷰, 세션, 유입 경로, 클릭 등은 Amplitude 자동 수집(autocapture)이 맡아요
// - 아래 track() 은 포트폴리오에서 꼭 보고 싶은 행동만 이름 붙여 따로 보내요
// - 내 방문 빼기: 아무 페이지에 ?notrack=1 을 붙여 한 번 열면 이 브라우저는 계속 제외돼요 (?notrack=0 으로 해제)
(function () {
  var API_KEY = 'c3602a5f5c75851f87a8f292d109a233'; // 포트폴리오 전용 Amplitude 프로젝트의 API 키
  var queue = [];
  window.track = function (name, props) { queue.push([name, props || {}]); };

  // 내 방문 제외 설정
  var optOut = false;
  try {
    var p = new URLSearchParams(location.search).get('notrack');
    if (p === '1') localStorage.setItem('amp-notrack', '1');
    if (p === '0') localStorage.removeItem('amp-notrack');
    optOut = localStorage.getItem('amp-notrack') === '1';
  } catch (e) {}
  if (optOut || API_KEY === 'AMPLITUDE_API_KEY') return;

  var s = document.createElement('script');
  s.src = 'https://cdn.amplitude.com/script/' + API_KEY + '.js';
  s.async = true;
  s.onload = function () {
    var amp = window.amplitude;
    if (!amp) return;
    if (window.sessionReplay) amp.add(window.sessionReplay.plugin({ sampleRate: 1 }));
    amp.init(API_KEY, {
      fetchRemoteConfig: true,
      autocapture: {
        attribution: true, pageViews: true, sessions: true, fileDownloads: true,
        formInteractions: true, elementInteractions: true, frustrationInteractions: true,
        webVitals: true, networkTracking: false
      }
    });
    window.track = function (name, props) { amp.track(name, props || {}); };
    queue.forEach(function (e) { amp.track(e[0], e[1]); });
    queue = [];
  };
  document.head.appendChild(s);
})();

(function () {
  function lang() { return (window.SITE && window.SITE.lang) || document.documentElement.lang || 'ko'; }
  var path = location.pathname;
  var caseMatch = path.match(/^\/case\/([^/]+)/);
  var pageCase = caseMatch ? caseMatch[1] : null;

  // 링크가 어디에 있었는지 (헤더 메뉴 / 푸터 / 케이스 본문 등)
  function where(el) {
    if (el.closest('#drop-contact')) return 'contact_menu';
    if (el.closest('footer, .footer, [role="contentinfo"]')) return 'footer';
    if (el.closest('header, nav')) return 'header';
    return pageCase ? 'case_body' : 'home_body';
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a, button, .case');
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var base = { page: path, lang: lang() };

    // 케이스 스터디 열기 (홈 카드, 케이스 하단 '다음 프로젝트' 등)
    var m = href.match(/^\/case\/([^/]+)/);
    if (m) {
      var cards = Array.prototype.slice.call(document.querySelectorAll('.case'));
      window.track('Case Study Clicked', Object.assign(base, {
        case: m[1],
        from: pageCase ? 'case_page' : 'home',
        from_case: pageCase,
        position: a.classList.contains('case') ? cards.indexOf(a) + 1 : null
      }));
      return;
    }
    // 아직 열리지 않은 카드 (비공개 / Coming soon)
    if (a.classList.contains('case') && !href && !e.target.closest('.unlock')) {
      window.track('Locked Case Clicked', Object.assign(base, { case: a.id.replace(/^case-/, ''), kind: a.getAttribute('data-cta-kind') }));
      return;
    }
    if (/resume\.pdf$/.test(href)) {
      window.track('Resume Clicked', Object.assign(base, { location: where(a) }));
      return;
    }
    var channel = /^mailto:/.test(href) ? 'email' : /linkedin\.com/.test(href) ? 'linkedin' : /instagram\.com/.test(href) ? 'instagram' : null;
    if (channel) {
      window.track('Contact Clicked', Object.assign(base, { channel: channel, location: where(a) }));
      return;
    }
    if (a.matches('button[aria-controls="drop-contact"]') && a.getAttribute('aria-expanded') !== 'true') {
      window.track('Contact Menu Opened', base);
      return;
    }
    if (a.hasAttribute('data-set-lang')) {
      window.track('Language Changed', { page: path, to: a.getAttribute('data-set-lang') });
    }
  }, true);

  // 케이스 스터디를 얼마나 읽었는지 (25 / 50 / 75 / 100% 스크롤)
  if (pageCase) {
    var marks = [25, 50, 75, 100], sent = {}, start = Date.now();
    function onScroll() {
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var pct = max <= 0 ? 100 : Math.round((window.scrollY / max) * 100);
      marks.forEach(function (mk) {
        if (pct >= mk && !sent[mk]) {
          sent[mk] = true;
          window.track('Case Study Read', { case: pageCase, depth: mk, seconds: Math.round((Date.now() - start) / 1000), lang: lang() });
        }
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
  }
})();
